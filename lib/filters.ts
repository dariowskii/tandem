import type { Settings } from './settings';
import { fullText, type RawPost } from './types';
import { t } from '@/lib/i18n';

/** Filtri economici applicati prima di spendere token. Ritorna il motivo dello scarto. */
export function prefilter(post: RawPost, filters: Settings['filters']): string | null {
  if (filters.skipPromoted && post.isPromoted) return t('diagnostics.filters.promoted');
  if (fullText(post).trim().length < filters.minChars) return t('diagnostics.filters.tooShort');
  const author = post.authorName.toLowerCase();
  if (filters.blockedAuthors.some((b) => b.trim() && author.includes(b.trim().toLowerCase()))) {
    return t('diagnostics.filters.blockedAuthor');
  }
  return null;
}
