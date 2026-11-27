import type { Settings } from './settings';
import { fullText, type RawPost } from './types';

/** Filtri economici applicati prima di spendere token. Ritorna il motivo dello scarto. */
export function prefilter(post: RawPost, filters: Settings['filters']): string | null {
  if (filters.skipPromoted && post.isPromoted) return 'Post promosso';
  if (fullText(post).trim().length < filters.minChars) return 'Testo troppo corto';
  const author = post.authorName.toLowerCase();
  if (filters.blockedAuthors.some((b) => b.trim() && author.includes(b.trim().toLowerCase()))) {
    return 'Autore in blocklist';
  }
  return null;
}
