import { storage } from 'wxt/utils/storage';
import type { Reaction } from './constants';

/*
 * Parte leggera dei consigli sui commenti: tipi, archivio e funzioni pure.
 * Il content script di LinkedIn importa solo da qui (niente provider, database
 * o coda nella pagina); la generazione vera sta in comment-advice.ts (background).
 */

/** Un commento visto in anteprima sotto un post del feed. */
export interface FeedComment {
  /** urn:li:comment:(activity:…,…) */
  urn: string;
  authorName: string;
  authorHeadline?: string;
  authorUrl?: string;
  text: string;
}

/** Il post a cui il commento risponde (solo ciò che serve al contesto). */
export interface CommentPostContext {
  urn: string;
  authorName: string;
  authorHeadline?: string;
  text: string;
}

export interface CommentAdvice {
  action: 'reply' | 'react' | 'skip';
  reaction: Reaction | null;
  reason: string;
  /** Risposta pronta (solo per action reply). */
  reply: string;
  at: number;
}

/** Consigli già chiesti, per commento: tornando sul post si rivedono senza una nuova richiesta. */
export const commentAdviceItem = storage.defineItem<Record<string, CommentAdvice>>('local:commentAdvice', { fallback: {} });

/**
 * Risposte consigliate da Tandem per i commenti di un post: quella del
 * commento indicato e quelle dei commenti dello stesso post (stesso ID attività).
 */
export function adviceDraftsFor(postUrn: string, commentUrn: string | undefined, all: Record<string, CommentAdvice>): string[] {
  const activity = /^urn:li:(?:activity|ugcPost|share):(\d+)$/.exec(postUrn)?.[1];
  return Object.entries(all)
    .filter(([key, a]) => a.reply.trim() && (key === commentUrn || (activity && key.includes(`:${activity},`))))
    .map(([, a]) => a.reply);
}

/** URN del commento dal componentkey di LinkedIn (replaceableComment_urn:li:comment:(activity:…,…)). */
export function commentUrnFromKey(key: string | null | undefined): string | null {
  const m = /urn:li:comment:\((?:activity|ugcPost):\d+,\d+\)/.exec(key ?? '');
  return m ? m[0] : null;
}
