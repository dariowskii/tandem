import { describe, expect, it } from 'vitest';
import { profileStats, synthesisSample, weekStart } from '@/lib/memory/profile';
import { shouldAutoSynthesize } from '@/lib/memory/synthesis';
import type { Interaction } from '@/lib/memory/types';
import { parseProfileSynthesis } from '@/lib/schema';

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

describe('statistiche del profilo', () => {
  it('conta tipi, mix di reazioni e relazioni, ignorando i no per le relazioni', () => {
    const list = [
      make({ reaction: 'like' }),
      make({ reaction: 'like', context: { author: 'B', relation: 'lead', topics: [], excerpt: '' } }),
      make({ reaction: 'celebrate' }),
      make({ type: 'comment', text: 'Come avete fatto?', origin: 'handwritten' }),
      make({ type: 'rating', text: 'no', rating: { liked: false }, context: { author: 'C', relation: 'competitor', topics: [], excerpt: '' } }),
    ];
    const s = profileStats(list, now);
    expect(s).toMatchObject({ total: 5, reactions: 3, comments: 1, ratings: 1 });
    expect(s.reactionMix).toEqual([
      { reaction: 'like', count: 2 },
      { reaction: 'celebrate', count: 1 },
    ]);
    expect(s.relations.lead).toBe(1);
    expect(s.relations.competitor).toBe(0);
    expect(s.questionRate).toBe(1);
  });

  it('trend dei temi: ultime 4 settimane contro le 4 precedenti', () => {
    const ctx = (topics: string[]) => ({ author: 'A', relation: 'other' as const, topics, excerpt: '' });
    const list = [
      ...[1, 3, 5].map((d) => make({ at: now - d * DAY, context: ctx(['AI']) })),
      ...[35, 40, 45].map((d) => make({ at: now - d * DAY, context: ctx(['Flutter']) })),
      make({ at: now - 2 * DAY, context: ctx(['ai']) }),
    ];
    const topics = profileStats(list, now).topics;
    expect(topics[0]).toMatchObject({ label: 'AI', recent: 4, trend: 'up' });
    expect(topics.find((t) => t.label === 'Flutter')).toMatchObject({ previous: 3, trend: 'down' });
  });

  it('accettazione e curva settimanale', () => {
    const list = [
      make({ type: 'comment', text: 'x', origin: 'ai_used', at: now }),
      make({ type: 'comment', text: 'y', origin: 'ai_edited', at: now }),
      make({ type: 'rating', text: 'z', rating: { liked: true, stars: 5 }, at: now - 14 * DAY }),
      make({ type: 'comment', text: 'scritto da me', origin: 'handwritten', at: now }),
    ];
    const s = profileStats(list, now);
    expect(s.acceptance).toBeCloseTo(2 / 3);
    expect(s.accuracy.map((p) => p.rate)).toEqual([1, 0.5]);
    expect(s.accuracy.at(-1)!.week).toBe(weekStart(now));
  });

  it('sentiment medio e stima del tono solo con abbastanza testi', () => {
    const ctx = (sentiment: number) => ({ author: 'A', relation: 'other' as const, topics: [], excerpt: '', sentiment });
    expect(profileStats([make({ context: ctx(0.6) }), make({ context: ctx(-0.2) })], now).sentiment).toBeCloseTo(0.2);
    expect(profileStats([make({ type: 'comment', text: 'a' })], now).tone).toBeNull();
    const tone = profileStats(['Perché?', 'Come mai?', 'Ok'].map((text) => make({ type: 'comment', text, style: 'question' })), now).tone!;
    expect(tone.curious).toBeGreaterThan(0.8);
    expect(tone.concise).toBe(1);
  });

  it('campione per la sintesi: niente valutazioni negative, prima i testi più pesanti', () => {
    const list = [
      make({ type: 'comment', text: 'usato', origin: 'ai_used' }),
      make({ type: 'comment', text: 'curato', origin: 'curated' }),
      make({ type: 'rating', text: 'bocciato', rating: { liked: false } }),
      make({ reaction: 'love' }),
    ];
    const { texts, reactions } = synthesisSample(list, 60, now);
    expect(texts.map((i) => i.text)).toEqual(['curato', 'usato']);
    expect(reactions).toBe('love: 1');
  });
});

describe('sintesi del profilo', () => {
  it('normalizza assi e liste', () => {
    const s = parseProfileSynthesis({
      headline: ' Tecnico curioso ',
      summary: 'Ok.',
      toneAxes: { technical: 1.4, curious: -1, ironic: 'x', empathetic: 0.5, concise: 0.2 },
      rules: ['a', 'a', ' ', 'b', 'c', 'd', 'e', 'f'],
      avoid: [],
    });
    expect(s.headline).toBe('Tecnico curioso');
    expect(s.toneAxes).toEqual({ technical: 1, curious: 0, ironic: 0.5, empathetic: 0.5, concise: 0.2 });
    expect(s.rules).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('aggiornamento automatico al massimo una volta al giorno, con almeno 10 novità', () => {
    const snap = { profileId: 'p', at: now - 2 * DAY, basedOn: 20, data: {} as never };
    expect(shouldAutoSynthesize(undefined, 9, now)).toBe(false);
    expect(shouldAutoSynthesize(undefined, 10, now)).toBe(true);
    expect(shouldAutoSynthesize(snap, 25, now)).toBe(false);
    expect(shouldAutoSynthesize(snap, 30, now)).toBe(true);
    expect(shouldAutoSynthesize({ ...snap, at: now - DAY / 2 }, 40, now)).toBe(false);
  });
});

describe('ritratto nel prompt di sistema', async () => {
  const { buildSystemPrompt } = await import('@/lib/providers/prompt');
  const { normalizeProfile } = await import('@/lib/profiles');
  it('aggiunge sintesi, regole e divieti solo se c’è il ritratto', () => {
    const base = normalizeProfile({});
    expect(buildSystemPrompt(base)).not.toContain('How the user engages');
    const p = buildSystemPrompt({ ...base, portrait: { summary: 'Fa domande tecniche.', rules: ['Parti da un dettaglio'], avoid: ['Hashtag'] } });
    expect(p).toContain('Fa domande tecniche.');
    expect(p).toContain('- Parti da un dettaglio');
    expect(p).toContain('Never:\n- Hashtag');
  });
});

describe('varianti fuori dalla precisione', () => {
  it('le valutazioni delle varianti non contano nell’accettazione', () => {
    const list = [
      make({ type: 'rating', text: 'a', rating: { liked: true } }),
      make({ type: 'rating', text: 'b', rating: { liked: false }, variant: true }),
    ];
    expect(profileStats(list, now).acceptance).toBe(1);
  });
});

describe('tetto della sintesi automatica', () => {
  it('un tentativo nelle ultime 24 ore blocca anche senza snapshot', () => {
    expect(shouldAutoSynthesize(undefined, 50, now, now - DAY / 3)).toBe(false);
    expect(shouldAutoSynthesize(undefined, 50, now, now - DAY - 1)).toBe(true);
  });
});
