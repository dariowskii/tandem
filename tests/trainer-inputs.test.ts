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
