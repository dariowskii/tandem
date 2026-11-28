import { describe, expect, it } from 'vitest';
import { findPair, type TrainingItem } from '@/lib/memory/trainer-queue';
import { reasonRules } from '@/lib/memory/training';

const item = (urn: string, key: string, primary: boolean, style: string | null): TrainingItem =>
  ({ key, urn, rec: {} as TrainingItem['rec'], text: key, style, action: 'comment', primary }) as TrainingItem;

describe('confronto A/B', () => {
  it('sceglie due risposte allo stesso post, la principale contro una variante di stile diverso', () => {
    const q = [item('u1', 'a', true, 'question'), item('u2', 'b', true, 'insight'), item('u2', 'c', false, 'insight'), item('u2', 'd', false, 'humor')];
    expect(findPair(q)!.map((i) => i.key)).toEqual(['b', 'd']);
    expect(findPair([item('u1', 'a', true, null)])).toBeNull();
  });
});

describe('perché no', () => {
  it('i motivi ricorrenti diventano regole, i casi isolati no', () => {
    const r = (reasons: string[], at: number) => ({ at, updatedAt: at, rating: { liked: false, reasons } });
    const rules = reasonRules([r(['long', 'generic'], 3), r(['long'], 2), r(['salesy'], 1), r(['bogus', 'generic'], 0)]);
    expect(rules.map((x) => [x.reason, x.count])).toEqual([
      ['long', 2],
      ['generic', 2],
    ]);
    expect(rules[0]!.prompt).toMatch(/shorter/);
  });
});

import { voiceSection } from '@/lib/providers/prompt';
import { normalizeProfile } from '@/lib/profiles';

describe('come scrivi', () => {
  it('tono per relazione e frasi entrano nel prompt solo se impostati', () => {
    expect(voiceSection(normalizeProfile({ id: 'p', name: 'Io' }))).toBe('');
    const p = normalizeProfile({ id: 'p', name: 'Io', toneByRelation: { lead: 'domande tecniche' }, phrasesUse: ['Curioso di sapere'], phrasesAvoid: ['Grande post!'] });
    expect(p.toneByRelation).toEqual({ lead: 'domande tecniche', colleague: '', competitor: '', watch: '' });
    const s = voiceSection(p);
    expect(s).toContain('- lead: domande tecniche');
    expect(s).toContain('"Curioso di sapere"');
    expect(s).toContain('never write these');
  });
});

import { outcomeWeight } from '@/lib/memory/score';
import { pendingOutcomes } from '@/lib/memory/store';
import { xpOf } from '@/lib/memory/gamification';
import type { Interaction } from '@/lib/memory/types';

describe('esito reale', () => {
  const H = 3_600_000;
  const now = 1_000 * H;
  const c = (p: Partial<Interaction>) => ({ id: Math.random().toString(), type: 'comment', origin: 'handwritten', text: 'ciao', at: now - 20 * H, ...p }) as Interaction;
  it('chiede l’esito dei commenti pubblicati da almeno 12 ore, non di quelli già segnati o salvati come esempio', () => {
    const list = [c({ id: 'ok' }), c({ id: 'fresh', at: now - 2 * H }), c({ id: 'done', outcome: 'replies' }), c({ id: 'cur', origin: 'curated' }), c({ id: 'old', at: now - 30 * 24 * H })];
    expect(pendingOutcomes(list, now).map((i) => i.id)).toEqual(['ok']);
  });
  it('ciò che funziona pesa di più e vale punti', () => {
    expect(outcomeWeight('connection')).toBeGreaterThan(outcomeWeight('replies'));
    expect(outcomeWeight('none')).toBeLessThan(1);
    expect(outcomeWeight(undefined)).toBe(1);
    expect(xpOf(c({ outcome: 'replies' }))).toBe(xpOf(c({})) + 2);
  });
});
