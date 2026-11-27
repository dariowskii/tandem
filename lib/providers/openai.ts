import OpenAI from 'openai';
import { ANALYSIS_JSON_SCHEMA, parseAnalysis } from '../schema';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { ConfigError, RetryableError, type ProviderFactory } from './types';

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

    async function complete(system: string, user: string, signal?: AbortSignal) {
      const messages = [
        { role: 'system' as const, content: system },
        { role: 'user' as const, content: user },
      ];
      if (jsonSchemaSupported) {
        try {
          return await client.chat.completions.create(
            {
              model,
              messages,
              response_format: {
                type: 'json_schema',
                json_schema: { name: 'analysis', strict: true, schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown> },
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
              content: `${system}\n\nReply with JSON only, matching this JSON Schema:\n${JSON.stringify(ANALYSIS_JSON_SCHEMA)}`,
            },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
        },
        { signal },
      );
    }

    return {
      async analyze(posts, profile, signal) {
        if (!model) throw new ConfigError('Nessun modello configurato');
        const { text, idToUrn } = buildUserPrompt(posts, profile);
        try {
          const res = await complete(buildSystemPrompt(profile), text, signal);
          const choice = res.choices[0];
          if (choice?.finish_reason === 'length') {
            throw new Error('Risposta troncata: riduci la dimensione del batch');
          }
          const content = choice?.message.content;
          if (!content) throw new Error('Risposta vuota dal modello');
          const suggestions = parseAnalysis(content, new Set(idToUrn.keys())).map((s) => ({
            ...s,
            postId: idToUrn.get(s.postId)!,
          }));
          return { suggestions, model: res.model || model };
        } catch (err) {
          throw mapError(err);
        }
      },

      async testConnection() {
        if (!model) throw new ConfigError('Nessun modello configurato');
        try {
          await client.models.list();
        } catch (err) {
          throw mapError(err);
        }
      },
    };
  };
}

function mapError(err: unknown): unknown {
  if (err instanceof OpenAI.RateLimitError) {
    const retryAfter = Number(err.headers?.get('retry-after'));
    return new RetryableError('Rate limit del provider', Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
  }
  if (err instanceof OpenAI.AuthenticationError) return new ConfigError('API key non valida');
  if (err instanceof OpenAI.InternalServerError || err instanceof OpenAI.APIConnectionError) {
    return new RetryableError(`Provider non raggiungibile: ${err.message}`);
  }
  return err;
}
