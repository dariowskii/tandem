import { storage } from 'wxt/utils/storage';
import type { RawPost } from './types';

/**
 * Commenti che hai già pubblicato su LinkedIn, trovati nel feed o nella tua
 * pagina attività, in attesa che tu li confermi per la memoria. La chiave è
 * l'URN del commento: lo stesso commento non entra mai due volte.
 */
export interface PastComment {
  commentUrn: string;
  postUrn: string;
  text: string;
  post: RawPost;
  source: 'feed' | 'activity';
  foundAt: number;
  status: 'new' | 'saved' | 'ignored';
}

export const pastCommentsItem = storage.defineItem<Record<string, PastComment>>('local:pastComments', { fallback: {} });

/** Il tuo profilo LinkedIn (slug di /in/<slug>/), per riconoscere i tuoi commenti. */
export const linkedinMeItem = storage.defineItem<{ slug: string; at: number } | null>('local:linkedinMe', { fallback: null });

/** urn:li:comment:(activity:123,456) → { post: urn:li:activity:123, comment: … } */
export function parseCommentUrn(key: string): { commentUrn: string; postUrn: string } | null {
  const m = /urn:li:comment:\((activity|ugcPost):(\d+),(\d+)\)/.exec(key);
  return m ? { commentUrn: m[0], postUrn: `urn:li:${m[1]}:${m[2]}` } : null;
}

/** Slug da un link profilo (/in/mario-rossi/ → mario-rossi). */
export function slugOf(href: string | null | undefined): string | null {
  const m = /\/in\/([^/?#]+)/.exec(href ?? '');
  return m ? decodeURIComponent(m[1]!).toLowerCase() : null;
}

/** Unisce i nuovi candidati senza duplicati (né commenti già salvati o ignorati). */
export function mergePast(current: Record<string, PastComment>, found: Omit<PastComment, 'status' | 'foundAt'>[], now = Date.now()): { next: Record<string, PastComment>; added: number } {
  const next = { ...current };
  let added = 0;
  for (const f of found) {
    if (next[f.commentUrn] || !f.text.trim()) continue;
    next[f.commentUrn] = { ...f, status: 'new', foundAt: now };
    added++;
  }
  return { next, added };
}
