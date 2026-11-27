import { describe, expect, it } from 'vitest';
import type { PostRecord } from '@/lib/db';
import { buildTrainingQueue, ratedKeys, ratingKey, trainingStreak } from '@/lib/memory/trainer-queue';
import type { Interaction } from '@/lib/memory/types';

const rec = (urn: string, relevance: number, draft: string, variants: { text: string; style: string | null }[] = []): PostRecord =>
  ({
    urn,
    state: 'analyzed',
    userState: 'open',
    post: { urn, authorName: 'A', text: 'post' },
    suggestion: { postId: urn, relevance, action: 'comment', reaction: 'like', commentDraft: draft, repostText: null, reason: '', style: 'question' },
    variants,
  }) as unknown as PostRecord;

const rating = (urn: string, text: string, at: number): Interaction =>
  ({ id: text, urn, profileId: 'p', type: 'rating', at, updatedAt: at, usedCount: 0, text, context: {} }) as unknown as Interaction;

describe('coda di allenamento', () => {
  it('mette prima le proposte per rilevanza, poi le varianti, ed esclude le valutate', () => {
    const records = [rec('a', 50, 'Bozza A', [{ text: 'Variante A1', style: 'praise' }]), rec('b', 90, 'Bozza B')];
    const q = buildTrainingQueue(records, new Set([ratingKey('a', 'variante  a1')]));
    expect(q.map((i) => i.text)).toEqual(['Bozza B', 'Bozza A']);
    expect(q.every((i) => i.primary)).toBe(true);
    const all = buildTrainingQueue(records, new Set());
    expect(all.at(-1)).toMatchObject({ text: 'Variante A1', primary: false, style: 'praise' });
  });

  it('salta varianti identiche alla bozza', () => {
    const q = buildTrainingQueue([rec('a', 50, 'Uguale', [{ text: 'uguale', style: null }])], new Set());
    expect(q).toHaveLength(1);
  });

  it('ratedKeys usa testo normalizzato', () => {
    expect(ratedKeys([rating('a', 'Ciao  Mondo', 0)]).has(ratingKey('a', 'ciao mondo'))).toBe(true);
  });
});

describe('serie di allenamento', () => {
  const day = 86_400_000;
  const now = new Date(2026, 10, 27, 12).getTime();
  it('conta oggi e i giorni consecutivi', () => {
    const r = [rating('a', '1', now), rating('a', '2', now - day), rating('a', '3', now - 2 * day), rating('a', '4', now - 4 * day)];
    expect(trainingStreak(r, now)).toEqual({ today: 1, streak: 3 });
  });
  it('la serie resta viva se oggi non hai ancora valutato', () => {
    expect(trainingStreak([rating('a', '1', now - day), rating('a', '2', now - 2 * day)], now)).toEqual({ today: 0, streak: 2 });
  });
  it('si azzera dopo un giorno saltato', () => {
    expect(trainingStreak([rating('a', '1', now - 2 * day)], now).streak).toBe(0);
  });
});
