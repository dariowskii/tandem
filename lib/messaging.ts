import type { Settings } from './settings';
import type { RawPost } from './types';

/** Messaggi verso il background. */
export type BackgroundMessage =
  | { type: 'posts:captured'; posts: RawPost[] }
  | { type: 'post:seen'; count: number }
  | { type: 'post:regenerate'; urn: string }
  | { type: 'posts:analyze'; urns: string[] }
  | { type: 'posts:discard'; urns: string[] }
  | { type: 'queue:retry' }
  | { type: 'queue:unblock' }
  | { type: 'posts:status'; urns: string[] }
  | { type: 'posts:done'; urns: string[] }
  /** L'utente ha copiato una risposta per usarla: va nella libreria delle risposte. */
  | { type: 'answer:used'; urn: string; text: string; via?: 'panel' | 'linkedin'; /** Risposta a un commento in anteprima (il suo URN), se il box era il suo. */ commentUrn?: string }
  /** L'utente salva a mano una risposta come esempio di qualità. */
  | { type: 'answer:save'; urn: string; text: string }
  /** Reazione lasciata (o cambiata) su LinkedIn su un post tracciato. */
  | { type: 'interaction:reaction'; urn: string; reaction: import('./schema').Reaction }
  | { type: 'interaction:unreact'; urn: string }
  /** «Com'è andata?»: esito reale di un commento pubblicato. */
  | { type: 'interaction:outcome'; id: string; outcome: import('./memory/types').Outcome | null }
  /** Allenamento: genera varianti (risponde con { ok, count } o { ok: false, error }). */
  | { type: 'train:variants'; limit?: number }
  | { type: 'profile:synthesize'; force?: boolean }
  | { type: 'memory:reindex' }
  | { type: 'ideas:generate'; hint?: string }
  | { type: 'persona:update'; force?: boolean }
  | { type: 'past:found'; items: Omit<import('./past-comments').PastComment, 'status' | 'foundAt'>[] }
  | { type: 'past:save'; commentUrns: string[] }
  | { type: 'past:ignore'; commentUrns: string[] }
  /** Etichetta a mano dell'autore di un post (null = torna alle regole). */
  /** Riepilogo per la sezione sul proprio profilo LinkedIn (risponde con ProfileInsights | null). Sola lettura. */
  | { type: 'insights:get' }
  /** Modelli installati nell'Ollama locale (risponde con { ok, models } o { ok: false, error }). */
  | { type: 'ollama:models'; baseUrl?: string }
  /** Genera il CV dal profilo LinkedIn importato (risponde con { ok, draft } o { ok: false, error }). */
  | { type: 'cv:generate' }
  /** Apre la pagina del CV in una nuova scheda. */
  | { type: 'cv:open' }
  /** Consiglio su un commento in anteprima (risponde con { ok, advice } o { ok: false, error }). */
  | { type: 'comment:advise'; post: import('./comment-advice').CommentPostContext; comment: import('./comment-advice').FeedComment }
  | { type: 'person:tag'; url: string; name: string; kind: import('./relationships').PersonKind | null }
  | { type: 'draft:translate'; urn: string; revert?: boolean }
  | { type: 'embedder:progress'; model: string; loaded: number; total: number }
  /** «Perché no?»: motivi di uno scarto nell'allenamento. */
  /** «Correggila tu»: la versione dell'utente di una proposta dell'allenamento. */
  | { type: 'train:correct'; urn: string; original: string; text: string; style?: string | null; variant?: boolean }
  /** Confronto A/B tra due risposte allo stesso post. */
  | { type: 'train:compare'; urn: string; winner: { text: string; style?: string | null; variant?: boolean }; loser: { text: string; style?: string | null; variant?: boolean } }
  | { type: 'train:reasons'; urn: string; text: string; reasons: string[] }
  | { type: 'train:rate'; urn: string; text: string; style?: string | null; liked: boolean; stars?: 1 | 2 | 3 | 4 | 5; variant?: boolean };

/** Stato di un post per i badge in pagina (niente dati sensibili, solo ciò che serve a disegnare). */
export interface PostBadgeStatus {
  urn: string;
  state: 'collected' | 'pending' | 'analyzed' | 'filtered' | 'error';
  userState: 'open' | 'done' | 'dismissed';
  action?: 'comment' | 'repost' | 'react' | 'skip';
  reaction?: string | null;
  relevance?: number;
  reason?: string;
  draft?: string | null;
  audience?: string;
  leadSignal?: string | null;
  /** In coda ma la coda è in pausa (configurazione o limiti): il badge non deve "girare" all'infinito. */
  paused?: boolean;
  pauseReason?: string | null;
  /** La bozza mostrata è una traduzione nella lingua del post (nome della lingua, nella lingua dell'interfaccia). */
  translatedTo?: string | null;
  /** In analisi adesso: fase del batch (memoria, semantica, immagini, modello, salvataggio). */
  phase?: 'memory' | 'semantic' | 'images' | 'model' | 'saving' | null;
}

/** Messaggi verso il content script della tab LinkedIn. */
export type ContentMessage =
  | { type: 'autoscroll:start'; limits: Settings['autoscroll'] }
  | { type: 'autoscroll:stop' }
  | { type: 'picker:start' }
  | { type: 'ping' };

export function sendToBackground(msg: BackgroundMessage): Promise<unknown> {
  return browser.runtime.sendMessage(msg);
}
