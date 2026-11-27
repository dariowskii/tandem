import { storage } from 'wxt/utils/storage';
import type { PostRecord } from './db';
import type { Profile } from './profiles';
import { classifyAuthor, type Relationship } from './relationships';

/** Risposta usata o salvata dall'utente, con il contesto in cui è nata. */
export interface SavedAnswer {
  id: string;
  text: string;
  kind: 'comment' | 'repost';
  /** used: copiata per pubblicarla; curated: salvata a mano come esempio di qualità. */
  source: 'used' | 'curated';
  /** true se l'utente l'ha scritta o modificata rispetto alla bozza dell'AI. */
  edited: boolean;
  usedCount: number;
  createdAt: number;
  updatedAt: number;
  profileId: string;
  context: {
    author: string;
    headline?: string;
    relation: Relationship;
    excerpt: string;
    reshareOf?: string;
  };
}

export const answersItem = storage.defineItem<SavedAnswer[]>('local:answers', { fallback: [] });

const MAX_ANSWERS = 400;
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

function relationOf(rec: PostRecord, profile: Profile): Relationship {
  const tag = classifyAuthor(rec.post, profile.relations);
  if (tag) return tag.kind;
  const a = rec.suggestion?.audience;
  return a === 'lead' || a === 'colleague' || a === 'competitor' ? a : 'other';
}

/** Aggiunge o aggiorna una risposta nella libreria (dedupe sul testo). */
export async function recordAnswer(rec: PostRecord, text: string, source: SavedAnswer['source'], profile: Profile): Promise<SavedAnswer | null> {
  const clean = text.trim();
  if (clean.length < 3) return null;
  const original = (rec.suggestion?.commentDraft ?? rec.suggestion?.repostText ?? '').trim();
  const now = Date.now();
  const list = await answersItem.getValue();
  const existing = list.find((a) => norm(a.text) === norm(clean) && a.profileId === profile.id);
  let saved: SavedAnswer;
  if (existing) {
    saved = {
      ...existing,
      usedCount: existing.usedCount + (source === 'used' ? 1 : 0),
      source: existing.source === 'curated' || source === 'curated' ? 'curated' : 'used',
      updatedAt: now,
    };
  } else {
    saved = {
      id: crypto.randomUUID(),
      text: clean,
      kind: rec.suggestion?.action === 'repost' ? 'repost' : 'comment',
      source,
      edited: norm(clean) !== norm(original),
      usedCount: source === 'used' ? 1 : 0,
      createdAt: now,
      updatedAt: now,
      profileId: profile.id,
      context: {
        author: rec.post.authorName,
        headline: rec.post.authorHeadline,
        relation: relationOf(rec, profile),
        excerpt: (rec.post.text || rec.post.reshare?.text || '').slice(0, 280),
        reshareOf: rec.post.reshare?.authorName,
      },
    };
  }
  const rest = list.filter((a) => a.id !== saved.id);
  // Oltre il limite si eliminano prima le risposte solo "usate", più vecchie.
  let next = [saved, ...rest];
  if (next.length > MAX_ANSWERS) {
    const curated = next.filter((a) => a.source === 'curated');
    const used = next.filter((a) => a.source !== 'curated').sort((a, b) => b.updatedAt - a.updatedAt);
    next = [...curated, ...used].slice(0, MAX_ANSWERS);
  }
  await answersItem.setValue(next);
  return saved;
}

/**
 * Esempi da mostrare al modello: prima quelli salvati a mano, poi quelli
 * modificati dall'utente e i più usati, privilegiando varietà di relazione.
 */
export function pickExamples(answers: SavedAnswer[], profileId: string, n = 6): SavedAnswer[] {
  const score = (a: SavedAnswer) =>
    (a.source === 'curated' ? 100 : 0) + (a.edited ? 30 : 0) + Math.min(a.usedCount, 10) * 3 + a.updatedAt / 1e13;
  const sorted = answers.filter((a) => a.profileId === profileId).sort((a, b) => score(b) - score(a));
  const out: SavedAnswer[] = [];
  const perRelation = new Map<string, number>();
  for (const a of sorted) {
    const k = a.context.relation;
    if ((perRelation.get(k) ?? 0) >= 3) continue;
    perRelation.set(k, (perRelation.get(k) ?? 0) + 1);
    out.push(a);
    if (out.length >= n) break;
  }
  return out;
}
