import { describe, expect, it } from 'vitest';
import { bestStreak, levelFor, progressFor, xpOf } from '@/lib/memory/gamification';
import type { Interaction } from '@/lib/memory/types';

const DAY = 86_400_000;
const now = new Date(2026, 10, 28, 12).getTime();
const day = (d: number) => new Date(2026, 10, 28 - d, 10).getTime();
let n = 0;
const make = (p: Partial<Interaction>): Interaction =>
  ({ id: `i${n++}`, urn: 'u', profileId: 'p', type: 'rating', at: now, updatedAt: now, usedCount: 0, context: { author: 'A', relation: 'other', topics: [], excerpt: '' }, ...p }) as Interaction;

describe('gamification dell’allenamento', () => {
  it('punti: vale di più ciò che dice di più su di te', () => {
    expect(xpOf(make({ type: 'rating', rating: { liked: true } }))).toBe(2);
    expect(xpOf(make({ type: 'rating', rating: { liked: true, stars: 5 } }))).toBe(3);
    expect(xpOf(make({ type: 'comment', origin: 'curated' }))).toBe(5);
    expect(xpOf(make({ type: 'comment', origin: 'handwritten' }))).toBe(4);
    expect(xpOf(make({ type: 'comment', origin: 'ai_used' }))).toBe(1);
    expect(xpOf(make({ type: 'reaction' }))).toBe(1);
  });

  it('livelli con avanzamento verso il prossimo', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, from: 0, to: 25, progress: 0 });
    expect(levelFor(40)).toMatchObject({ level: 2, from: 25, to: 60 });
    expect(levelFor(5000)).toMatchObject({ level: 10, to: null, progress: 1 });
  });

  it('serie più lunga anche se interrotta', () => {
    const r = (d: number) => make({ at: day(d), updatedAt: day(d) });
    expect(bestStreak([r(10), r(9), r(8), r(7), r(3), r(2)])).toBe(4);
    expect(bestStreak([])).toBe(0);
  });

  it('badge e sintonia dai dati', () => {
    const list = [
      ...Array.from({ length: 10 }, () => make({ rating: { liked: true, stars: 4 }, style: 'question' })),
      make({ rating: { liked: false }, style: 'praise', at: day(1), updatedAt: day(1) }),
      make({ type: 'comment', origin: 'handwritten' }),
    ];
    const p = progressFor(list, 1, 10, now);
    const earned = p.badges.filter((b) => b.earned).map((b) => b.id);
    expect(earned).toEqual(expect.arrayContaining(['firstSwipe', 'dailyGoal', 'firstRule']));
    expect(earned).not.toContain('streak7');
    expect(p.today).toBe(10);
    expect(p.streak).toBe(2);
    expect(p.attunement).toBeGreaterThan(0);
    expect(p.attunement).toBeLessThanOrEqual(100);
    expect(p.badges.find((b) => b.id === 'stylist')).toMatchObject({ value: 2, goal: 5, earned: false });
    void DAY;
  });
});
