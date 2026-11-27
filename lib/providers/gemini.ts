import { ApiError, GoogleGenAI } from '@google/genai';
import { analyzeViaJson } from './analyze';
import { ConfigError, RetryableError, type AiProvider, type ProviderFactory } from './types';
import { t } from '@/lib/i18n';

export const createGeminiProvider: ProviderFactory = (config) => {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  const model = config.model;

  const provider: AiProvider = {
    supportsImages: true,
    analyze: (posts, profile, signal) => analyzeViaJson(provider, posts, profile, signal),

    async generateJson(req, signal) {
      if (!model) throw new ConfigError(t('errors.noModel'));
      try {
        const res = await ai.models.generateContent({
          model,
          contents: req.images?.length
            ? [
                {
                  role: 'user',
                  parts: [
                    { text: req.user },
                    ...req.images.flatMap((img) => [{ text: `Image ${img.label}:` }, { inlineData: { mimeType: img.mediaType, data: img.data } }]),
                  ],
                },
              ]
            : req.user,
          config: { systemInstruction: req.system, responseMimeType: 'application/json', responseJsonSchema: req.schema, abortSignal: signal },
        });
        const content = res.text;
        if (!content) throw new Error(t('errors.gemini.empty'));
        return { data: content, model };
      } catch (err) {
        throw mapError(err);
      }
    },

    async testConnection() {
      if (!model) throw new ConfigError(t('errors.noModel'));
      try {
        await ai.models.get({ model });
      } catch (err) {
        throw mapError(err);
      }
    },
  };
  return provider;
};

function mapError(err: unknown): unknown {
  if (err instanceof ApiError) {
    if (err.status === 429) return new RetryableError(t('errors.gemini.rateLimit'));
    if (err.status >= 500) return new RetryableError(t('errors.gemini.unreachable', { message: err.message }));
    if (err.status === 401 || err.status === 403) return new ConfigError(t('errors.gemini.auth', { message: err.message }));
  }
  return err;
}
