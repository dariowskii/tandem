import type { Profile } from '../profiles';
import type { RawPost } from '../types';
import type { Suggestion } from '../schema';
import type { ProviderConfig } from '../settings';

export interface AnalyzeResult {
  /** Suggerimenti con postId già rimappato all'URN. */
  suggestions: Suggestion[];
  model: string;
}

export interface AiProvider {
  analyze(posts: RawPost[], profile: Profile, signal?: AbortSignal): Promise<AnalyzeResult>;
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
