import Anthropic from '@anthropic-ai/sdk';
import { ANALYSIS_JSON_SCHEMA, parseAnalysis } from '../schema';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { ConfigError, RetryableError, type ProviderFactory } from './types';

export const createAnthropicProvider: ProviderFactory = (config) => {
  const client = new Anthropic({
    apiKey: config.apiKey,
    // La chiave resta nel background dell'estensione, mai in una pagina web.
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
  });
  const model = config.model || 'claude-opus-5-5';

  return {
    async analyze(posts, profile, signal) {
      const { text, idToUrn } = buildUserPrompt(posts, profile);
      try {
        const response = await client.beta.messages.create(
          {
            model,
            max_tokens: 16000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system: [
              { type: 'text', text: buildSystemPrompt(profile), cache_control: { type: 'ephemeral' } },
            ],
            messages: [{ role: 'user', content: text }],
            output_config: {
              effort: 'low',
              format: { type: 'json_schema', schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown> },
            },
          },
          { signal },
        );
        if (response.stop_reason === 'refusal') {
          throw new Error(`Il modello ha rifiutato il batch (${response.stop_details?.category ?? 'n/d'})`);
        }
        if (response.stop_reason === 'max_tokens') {
          throw new Error('Risposta troncata (max_tokens): riduci la dimensione del batch');
        }
        const json = response.content
          .map((b) => (b.type === 'text' ? b.text : ''))
          .join('');
        const suggestions = parseAnalysis(json, new Set(idToUrn.keys())).map((s) => ({
          ...s,
          postId: idToUrn.get(s.postId)!,
        }));
        return { suggestions, model: response.model };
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
};

function mapError(err: unknown): unknown {
  if (err instanceof Anthropic.RateLimitError) {
    const retryAfter = Number(err.headers?.get('retry-after'));
    return new RetryableError('Rate limit Anthropic', Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
  }
  if (err instanceof Anthropic.AuthenticationError) return new ConfigError('API key Anthropic non valida');
  if (err instanceof Anthropic.InternalServerError || err instanceof Anthropic.APIConnectionError) {
    return new RetryableError(`Anthropic non raggiungibile: ${err.message}`);
  }
  return err;
}
