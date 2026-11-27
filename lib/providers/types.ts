import type { Profile } from '../profiles';
import type { RawPost } from '../types';
import type { Suggestion } from '../schema';
import type { ProviderConfig } from '../settings';

export interface AnalyzeResult {
  /** Suggerimenti con postId già rimappato all'URN. */
  suggestions: Suggestion[];
  model: string;
}

/** Richiesta generica con output JSON vincolato a uno schema (analisi, varianti, sintesi del profilo). */
export interface JsonRequest {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  name: string;
  maxTokens?: number;
}

export interface JsonResult {
  /** JSON già interpretato (o stringa JSON da interpretare). */
  data: unknown;
  model: string;
}

export interface AiProvider {
  analyze(posts: RawPost[], profile: Profile, signal?: AbortSignal): Promise<AnalyzeResult>;
  generateJson(req: JsonRequest, signal?: AbortSignal): Promise<JsonResult>;
  testConnection(): Promise<void>;
}

export type ProviderFactory = (config: ProviderConfig) => AiProvider;

/** Errore da riprovare più tardi (rate limit, 5xx, rete). */
export class RetryableError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'RetryableError';
  }
}

/** Errore di configurazione (chiave mancante o non valida, modello assente): la coda si mette in pausa. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}
