import { ApiError, GoogleGenAI } from '@google/genai';
import { ANALYSIS_JSON_SCHEMA, parseAnalysis } from '../schema';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { ConfigError, RetryableError, type ProviderFactory } from './types';

export const createGeminiProvider: ProviderFactory = (config) => {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  const model = config.model;

  return {
    async analyze(posts, profile, signal) {
      if (!model) throw new ConfigError('Nessun modello configurato');
      const { text, idToUrn } = buildUserPrompt(posts, profile);
      try {
        const res = await ai.models.generateContent({
          model,
          contents: text,
          config: {
            systemInstruction: buildSystemPrompt(profile),
            responseMimeType: 'application/json',
            responseJsonSchema: ANALYSIS_JSON_SCHEMA,
            abortSignal: signal,
          },
        });
        const content = res.text;
        if (!content) throw new Error('Risposta vuota da Gemini');
        const suggestions = parseAnalysis(content, new Set(idToUrn.keys())).map((s) => ({
          ...s,
          postId: idToUrn.get(s.postId)!,
        }));
        return { suggestions, model };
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
};

function mapError(err: unknown): unknown {
  if (err instanceof ApiError) {
    if (err.status === 429) return new RetryableError('Rate limit Gemini');
    if (err.status >= 500) return new RetryableError(`Gemini non raggiungibile: ${err.message}`);
    if (err.status === 401 || err.status === 403) return new ConfigError(`Gemini: ${err.message}`);
  }
  return err;
}
