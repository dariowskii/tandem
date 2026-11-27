import Anthropic from '@anthropic-ai/sdk';
import { analyzeViaJson } from './analyze';
import { ConfigError, RetryableError, type AiProvider, type ProviderFactory } from './types';
import { t } from '@/lib/i18n';

export const createAnthropicProvider: ProviderFactory = (config) => {
  const client = new Anthropic({
    apiKey: config.apiKey,
    // La chiave resta nel background dell'estensione, mai in una pagina web.
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
  });
  const model = config.model || 'claude-opus-5-5';

  const provider: AiProvider = {
    supportsImages: true,
    analyze: (posts, profile, signal) => analyzeViaJson(provider, posts, profile, signal),

    async generateJson(req, signal) {
      try {
        const response = await client.beta.messages.create(
          {
            model,
            max_tokens: req.maxTokens ?? 16000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            // Prompt di sistema stabile: in cache tra un batch e l'altro.
            system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
            messages: [
              {
                role: 'user',
                content: req.images?.length
                  ? [
                      { type: 'text' as const, text: req.user },
                      ...req.images.flatMap((img) => [
                        { type: 'text' as const, text: `Image ${img.label}:` },
                        { type: 'image' as const, source: { type: 'base64' as const, media_type: img.mediaType as 'image/jpeg', data: img.data } },
                      ]),
                    ]
                  : req.user,
              },
            ],
            output_config: { effort: 'low', format: { type: 'json_schema', schema: req.schema } },
          },
          { signal },
        );
        if (response.stop_reason === 'refusal') {
          throw new Error(t('errors.anthropic.refused', { category: response.stop_details?.category ?? t('errors.anthropic.refusedUnknown') }));
        }
        if (response.stop_reason === 'max_tokens') {
          throw new Error(t('errors.anthropic.truncated'));
        }
        const json = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
        return { data: json, model: response.model };
      } catch (err) {
        throw mapError(err);
      }
    },

    async testConnection() {
      try {
        await client.models.retrieve(model);
      } catch (err) {
        throw mapError(err);
      }
    },
  };
  return provider;
};

function mapError(err: unknown): unknown {
  if (err instanceof Anthropic.RateLimitError) {
    const retryAfter = Number(err.headers?.get('retry-after'));
    return new RetryableError(t('errors.anthropic.rateLimit'), Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
  }
  if (err instanceof Anthropic.AuthenticationError) return new ConfigError(t('errors.anthropic.invalidKey'));
  if (err instanceof Anthropic.InternalServerError || err instanceof Anthropic.APIConnectionError) {
    return new RetryableError(t('errors.anthropic.unreachable', { message: err.message }));
  }
  return err;
}
