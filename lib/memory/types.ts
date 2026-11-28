import type { Relationship } from '../relationships';
import type { Reaction } from '../schema';

/** Snapshot del post al momento dell'interazione (il post può sparire dal DB). */
export interface PostContext {
  author: string;
  headline?: string;
  relation: Relationship;
  topics: string[];
  /** -1 (critico) … 1 (positivo), se l'analisi l'ha stimato. */
  sentiment?: number;
  excerpt: string;
  reshareOf?: string;
}

/**
 * Da dove viene un testo:
 * - curated: salvato a mano come esempio di qualità
 * - handwritten: scritto dall'utente (es. pubblicato dal box di LinkedIn)
 * - ai_edited: bozza AI modificata
 * - ai_used: bozza AI usata così com'è
 */
export type Origin = 'curated' | 'handwritten' | 'ai_edited' | 'ai_used';

export type InteractionType = 'reaction' | 'comment' | 'repost' | 'rating';

/** Cosa è successo dopo aver pubblicato: risposte, un nuovo contatto o lead, niente. */
export type Outcome = 'replies' | 'connection' | 'none';

export interface Interaction {
  id: string;
  urn: string;
  profileId: string;
  type: InteractionType;
  at: number;
  updatedAt: number;
  usedCount: number;
  context: PostContext;
  /** Reazione lasciata su LinkedIn (type reaction). */
  reaction?: Reaction;
  /** Testo della risposta (comment, repost, rating). */
  text?: string;
  origin?: Origin;
  editRatio?: number;
  /** Bozza AI di partenza, se c'era. */
  aiDraft?: string | null;
  /** URN del commento pubblicato su LinkedIn, se importato dai tuoi commenti passati. */
  commentUrn?: string;
  /** Valutazione di una variante (stile volutamente diverso), non della proposta principale. */
  variant?: boolean;
  /** Valutazione nell'allenamento a swipe. */
  rating?: { liked: boolean; stars?: 1 | 2 | 3 | 4 | 5; /** Perché no: motivi scelti dopo uno scarto (vedi REJECT_REASONS). */ reasons?: string[] };
  /** Stile dichiarato dal modello per la risposta (question, insight, praise…). */
  style?: string;
  /** Esito reale di un commento pubblicato, segnato dall'utente («Com'è andata?»). */
  outcome?: Outcome;
  outcomeAt?: number;
  /** Azione proposta per il post (comment/repost), utile al contesto. */
  action?: 'comment' | 'repost';
}

/** Risposta già pronta per il prompt. */
export interface MemoryExample {
  interaction: Interaction;
  score: number;
}
