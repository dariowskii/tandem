import { ApiError, GoogleGenAI } from '@google/genai';
import { analyzeViaJson } from './analyze';
import { ConfigError, RetryableError, type AiProvider, type ProviderFactory } from './types';

export const createGeminiProvider: ProviderFactory = (config) => {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  const model = config.model;

  const provider: AiProvider = {
    analyze: (posts, profile, signal) => analyzeViaJson(provider, posts, profile, signal),

    async generateJson(req, signal) {
      if (!model) throw new ConfigError('Nessun modello configurato');
      try {
        const res = await ai.models.generateContent({
          model,
          contents: req.user,
          config: { systemInstruction: req.system, responseMimeType: 'application/json', responseJsonSchema: req.schema, abortSignal: signal },
        });
        const content = res.text;
        if (!content) throw new Error('Risposta vuota da Gemini');
        return { data: content, model };
      } catch (err) {
        throw mapError(err);
      }
    },

    async testConnection() {
      if (!model) throw new ConfigError('Nessun modello configurato');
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
    if (err.status === 429) return new RetryableError('Rate limit Gemini');
    if (err.status >= 500) return new RetryableError(`Gemini non raggiungibile: ${err.message}`);
    if (err.status === 401 || err.status === 403) return new ConfigError(`Gemini: ${err.message}`);
  }
  return err;
}
