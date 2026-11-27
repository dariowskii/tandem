import OpenAI from 'openai';
import { analyzeViaJson } from './analyze';
import { ConfigError, RetryableError, type AiProvider, type JsonRequest, type ProviderFactory } from './types';
import { t } from '@/lib/i18n';

/**
 * OpenAI, OpenRouter e qualsiasi endpoint compatibile (Ollama, LM Studio).
 * Gli endpoint locali spesso non supportano json_schema: in quel caso si
 * ripiega su json_object con lo schema descritto nel prompt.
 */
export function createOpenAiCompatibleProvider(defaultBaseUrl?: string): ProviderFactory {
  return (config) => {
    const client = new OpenAI({
      apiKey: config.apiKey || 'not-needed',
      baseURL: config.baseUrl || defaultBaseUrl,
      dangerouslyAllowBrowser: true,
      maxRetries: 1,
    });
    const model = config.model;
    let jsonSchemaSupported = true;

    async function complete(req: JsonRequest, signal?: AbortSignal) {
      try {
        return await completeOnce(req, signal);
      } catch (err) {
        // Endpoint senza supporto immagini (molti modelli locali): si riprova solo con il testo (e le descrizioni).
        if (req.images?.length && err instanceof OpenAI.BadRequestError) return completeOnce({ ...req, images: undefined }, signal);
        throw err;
      }
    }

    async function completeOnce({ system, user, schema, name, images }: JsonRequest, signal?: AbortSignal) {
      const userContent = images?.length
        ? [
            { type: 'text' as const, text: user },
            ...images.flatMap((img) => [
              { type: 'text' as const, text: `Image ${img.label}:` },
              { type: 'image_url' as const, image_url: { url: `data:${img.mediaType};base64,${img.data}` } },
            ]),
          ]
        : user;
      const messages = [
        { role: 'system' as const, content: system },
        { role: 'user' as const, content: userContent },
      ];
      if (jsonSchemaSupported) {
        try {
          return await client.chat.completions.create(
            {
              model,
              messages,
              response_format: {
                type: 'json_schema',
                json_schema: { name, strict: true, schema },
              },
            },
            { signal },
          );
        } catch (err) {
          if (!(err instanceof OpenAI.BadRequestError)) throw err;
          jsonSchemaSupported = false;
        }
      }
      return client.chat.completions.create(
        {
          model,
          messages: [
            {
              role: 'system',
              content: `${system}\n\nReply with JSON only, matching this JSON Schema:\n${JSON.stringify(schema)}`,
            },
            { role: 'user', content: userContent },
          ],
          response_format: { type: 'json_object' },
        },
        { signal },
      );
    }

    const provider: AiProvider = {
      supportsImages: true,
    analyze: (posts, profile, signal) => analyzeViaJson(provider, posts, profile, signal),

      async generateJson(req, signal) {
        if (!model) throw new ConfigError(t('errors.noModel'));
        try {
          const res = await complete(req, signal);
          const choice = res.choices[0];
          if (choice?.finish_reason === 'length') throw new Error(t('errors.openai.truncated'));
          const content = choice?.message.content;
          if (!content) throw new Error(t('errors.openai.empty'));
          return { data: content, model: res.model || model };
        } catch (err) {
          throw mapError(err);
        }
      },

      async testConnection() {
        if (!model) throw new ConfigError(t('errors.noModel'));
        try {
          await client.models.list();
        } catch (err) {
          throw mapError(err);
        }
      },
    };
    return provider;
  };
}

function mapError(err: unknown): unknown {
  if (err instanceof OpenAI.RateLimitError) {
    const retryAfter = Number(err.headers?.get('retry-after'));
    return new RetryableError(t('errors.openai.rateLimit'), Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
  }
  if (err instanceof OpenAI.AuthenticationError) return new ConfigError(t('errors.openai.invalidKey'));
  if (err instanceof OpenAI.InternalServerError || err instanceof OpenAI.APIConnectionError) {
    return new RetryableError(t('errors.openai.unreachable', { message: err.message }));
  }
  return err;
}
