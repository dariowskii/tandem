import { describe, expect, it } from 'vitest';
import { buildInsights, dailyActivity, pickTip } from '@/lib/insights';
import { profileStats } from '@/lib/memory/profile';
import type { Interaction } from '@/lib/memory/types';
import { normalizeProfile } from '@/lib/profiles';

const DAY = 86_400_000;
const now = new Date(2026, 10, 27, 12).getTime();
let n = 0;
const make = (p: Partial<Interaction>): Interaction =>
  ({
    id: `i${n++}`,
    urn: `u${n}`,
    profileId: 'p',
    type: 'reaction',
    at: now,
    updatedAt: now,
    usedCount: 0,
    context: { author: 'A', relation: 'other', topics: [], excerpt: '' },
    ...p,
  }) as Interaction;
const comment = (daysAgo: number, text = 'Bel lavoro, complimenti al team.', relation: Interaction['context']['relation'] = 'other') =>
  make({ type: 'comment', text, origin: 'handwritten', at: now - daysAgo * DAY, context: { author: 'A', relation, topics: [], excerpt: '' } });
const profile = (persona = '') => normalizeProfile({ id: 'p', name: 'Io', persona });

describe('attività giornaliera', () => {
  it('conta per giorno dal più vecchio a oggi, senza le valutazioni', () => {
    const list = [make({ at: now }), make({ at: now - DAY }), make({ at: now - DAY }), make({ type: 'rating', at: now }), make({ at: now - 20 * DAY })];
    const days = dailyActivity(list, 14, now);
    expect(days).toHaveLength(14);
    expect(days[13]).toBe(1);
    expect(days[12]).toBe(2);
    expect(days.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe('consiglio rapido', () => {
  const tip = (list: Interaction[], persona = '') => pickTip(profileStats(list, now), list, profile(persona), undefined, now).key;

  it('invita a iniziare con pochi dati', () => {
    expect(tip([make({})])).toBe('start');
  });

  it('segnala il calo di ritmo rispetto alla settimana prima', () => {
    const list = [comment(8), comment(9), comment(10), comment(11), comment(1)];
    expect(pickTip(profileStats(list, now), list, profile(), undefined, now)).toEqual({ key: 'quiet', params: { now: 1, before: 4 } });
  });

  it('suggerisce le domande quando mancano, poi i lead, poi la persona', () => {
    const list = [0, 1, 2, 3, 4].map((d) => comment(d, 'Ottimo spunto, grazie per la condivisione.', 'colleague'));
    expect(tip(list)).toBe('questions');
    const withQuestions = list.map((i) => ({ ...i, text: 'Come lo avete misurato?' }));
    expect(tip(withQuestions)).toBe('leads');
    const withLead = [...withQuestions.slice(1), comment(0, 'E i costi?', 'lead')];
    expect(tip(withLead)).toBe('persona');
    expect(tip(withLead, '## Chi sono\n- dev')).toBe('steady');
  });
});

describe('riepilogo per il profilo', () => {
  it('unisce statistiche, attività e consiglio senza sintesi AI', () => {
    const list = [comment(0, 'Domanda: e i costi?'), make({ reaction: 'like' }), make({ reaction: 'celebrate', at: now - DAY })];
    const out = buildInsights(profile(), list, undefined, now);
    expect(out.comments).toBe(1);
    expect(out.reactions).toBe(2);
    expect(out.activity.at(-1)).toBe(2);
    expect(out.headline).toBeNull();
    expect(out.summary.length).toBeGreaterThan(0);
    expect(out.tip.key).toBe('persona');
  });
});
