import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from 'wxt/utils/storage';
import { clearMemory, type PostRecord } from '@/lib/db';
import { interactionWeight, originFor, originWeight, recencyWeight, starWeight } from '@/lib/memory/score';
import { listInteractions, migrateLegacyAnswers, prune, recordReaction, recordText, removeReaction } from '@/lib/memory/store';
import type { Interaction } from '@/lib/memory/types';
import { normalizeProfile, RelationsSchema } from '@/lib/profiles';
import { buildSystemPrompt, buildUserPrompt } from '@/lib/providers/prompt';
import { editRatio } from '@/lib/text';

const DAY = 86_400_000;
const profile = normalizeProfile({ id: 'p1', name: 'Azienda', relations: RelationsSchema.parse({ targetRoles: ['CTO'] }) });

const rec = (over: Partial<PostRecord['post']> = {}, draft = 'Bozza AI sul vostro outbox'): PostRecord => ({
  urn: 'urn:li:activity:1',
  state: 'analyzed',
  userState: 'open',
  post: { urn: 'urn:li:activity:1', url: '', hasRealUrn: true, authorName: 'Giulia', authorHeadline: 'CTO @ Fintech', text: 'Abbiamo migrato a eventi', isPromoted: false, capturedAt: 0, ...over },
  suggestion: {
    postId: 'urn:li:activity:1', relevance: 90, action: 'comment', reaction: 'like', commentDraft: draft, repostText: null, reason: 'r',
    audience: 'lead', leadSignal: null, postTopics: ['.NET', 'architetture'], postSentiment: 0.6, style: 'question',
  },
});

const base = (over: Partial<Interaction>): Interaction => ({
  id: 'x', urn: 'u', profileId: 'p1', type: 'comment', at: 0, updatedAt: 0, usedCount: 1,
  context: { author: 'a', relation: 'other', topics: [], excerpt: '' }, text: 't', ...over,
});

beforeEach(async () => {
  fakeBrowser.reset();
  await clearMemory();
});

describe('editRatio', () => {
  it('0 se identico, 1 se riscritto o senza bozza', () => {
    expect(editRatio('Ottimo punto davvero', 'ottimo  punto, davvero!')).toBe(0);
    expect(editRatio(null, 'qualcosa')).toBe(1);
    expect(editRatio('uno due tre quattro', 'uno due tre cinque')).toBeCloseTo(0.25);
  });
});

describe('pesi', () => {
  it('origine: curated > handwritten > ai_edited > ai_used', () => {
    expect(originWeight('curated')).toBe(3);
    expect(originWeight('handwritten')).toBe(2.5);
    expect(originWeight('ai_edited', 1)).toBeCloseTo(2.0);
    expect(originWeight('ai_edited', 0)).toBeCloseTo(1.3);
    expect(originWeight('ai_used')).toBe(1);
  });

  it('stelle e "no" nell’allenamento', () => {
    expect(starWeight(5)).toBe(3);
    expect(starWeight(1)).toBe(0.6);
    expect(interactionWeight(base({ origin: 'curated', rating: { liked: false } }))).toBe(0);
    expect(interactionWeight(base({ origin: 'ai_used', rating: { liked: true, stars: 5 } }))).toBeGreaterThan(interactionWeight(base({ origin: 'ai_used' })));
  });

  it('decadimento solo per le bozze AI, mai sotto 0.5', () => {
    const now = 1000 * DAY;
    expect(recencyWeight(base({ origin: 'ai_used', updatedAt: now - 120 * DAY }), now)).toBeCloseTo(0.5);
    expect(recencyWeight(base({ origin: 'ai_used', updatedAt: now - 900 * DAY }), now)).toBe(0.5);
    expect(recencyWeight(base({ origin: 'handwritten', updatedAt: 0 }), now)).toBe(1);
  });

  it('origine dal canale e dalla distanza dalla bozza', () => {
    expect(originFor({ curated: true, via: 'panel', ratio: 0, hadDraft: true })).toBe('curated');
    expect(originFor({ curated: false, via: 'linkedin', ratio: 0.9, hadDraft: true })).toBe('handwritten');
    expect(originFor({ curated: false, via: 'linkedin', ratio: 0.2, hadDraft: true })).toBe('ai_edited');
    expect(originFor({ curated: false, via: 'panel', ratio: 0, hadDraft: true })).toBe('ai_used');
    expect(originFor({ curated: false, via: 'panel', ratio: 1, hadDraft: false })).toBe('handwritten');
  });
});

describe('archivio delle interazioni', () => {
  it('salva testo con contesto, origine e temi del post', async () => {
    const i = (await recordText({ rec: rec(), text: 'Come gestite l’idempotenza dei consumer?', profile, curated: false, via: 'linkedin' }))!;
    expect(i).toMatchObject({ type: 'comment', origin: 'handwritten', style: 'question', context: { author: 'Giulia', relation: 'lead', topics: ['.NET', 'architetture'], sentiment: 0.6 } });
  });

  it('una risposta a un commento nata dal consiglio di Tandem conta come derivata dall’AI', async () => {
    const draft = 'Sì: circa 40 ore al mese in meno. Ti racconto volentieri come l’abbiamo misurato.';
    const used = (await recordText({ rec: rec(), text: draft, profile, curated: false, via: 'linkedin', extraDrafts: [draft] }))!;
    expect(used).toMatchObject({ origin: 'ai_used', aiDraft: draft });
    const edited = (await recordText({ rec: rec(), text: 'Sì: circa 40 ore al mese in meno. Te lo racconto volentieri.', profile, curated: false, via: 'linkedin', extraDrafts: [draft] }))!;
    expect(edited.origin).toBe('ai_edited');
    const other = (await recordText({ rec: rec(), text: 'Completamente diverso, scritto da me a mano.', profile, curated: false, via: 'linkedin', extraDrafts: [draft] }))!;
    expect(other.origin).toBe('handwritten');
  });

  it('non duplica lo stesso testo: conta gli usi e tiene l’origine più forte', async () => {
    await recordText({ rec: rec(), text: 'Ottimo punto!', profile, curated: false, via: 'panel' });
    await recordText({ rec: rec(), text: ' ottimo  punto! ', profile, curated: false, via: 'panel' });
    await recordText({ rec: rec(), text: 'Ottimo punto!', profile, curated: true, via: 'panel' });
    const list = await listInteractions('p1');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ usedCount: 2, origin: 'curated' });
  });

  it('una reazione per post, si può togliere', async () => {
    await recordReaction(rec(), 'like', profile);
    await recordReaction(rec(), 'celebrate', profile);
    let reactions = await listInteractions('p1', ['reaction']);
    expect(reactions).toHaveLength(1);
    expect(reactions[0]!.reaction).toBe('celebrate');
    await removeReaction('urn:li:activity:1', 'p1');
    reactions = await listInteractions('p1', ['reaction']);
    expect(reactions).toHaveLength(0);
  });

  it('migra la vecchia libreria da storage.local', async () => {
    const legacy = storage.defineItem<unknown[]>('local:answers', { fallback: [] });
    await legacy.setValue([
      { id: 'a1', text: 'Vecchia risposta', kind: 'comment', source: 'curated', edited: true, usedCount: 2, createdAt: 1, updatedAt: 2, profileId: 'p1', context: { author: 'Anna', relation: 'lead', excerpt: 'post' } },
    ]);
    expect(await migrateLegacyAnswers()).toBe(1);
    expect((await listInteractions('p1'))[0]).toMatchObject({ id: 'a1', origin: 'curated', context: { topics: [] } });
    expect(await legacy.getValue()).toEqual([]);
    expect(await migrateLegacyAnswers()).toBe(0);
  });

  it('la potatura non tocca gli esempi protetti', async () => {
    expect(await prune('p1')).toBe(0);
  });
});

describe('prompt', () => {
  it('gli esempi entrano dentro il post, il prompt di sistema non cambia', async () => {
    const i = (await recordText({ rec: rec(), text: 'Come gestite l’idempotenza?', profile, curated: true, via: 'panel' }))!;
    const post = rec().post;
    const { text } = buildUserPrompt([post], { ...profile, memory: new Map([[post.urn, [i]]]) });
    expect(text).toMatch(/<past_replies>[\s\S]*\[lead\][\s\S]*saved by the user[\s\S]*Come gestite l’idempotenza\?[\s\S]*<\/past_replies>\n<\/post>/);
    expect(buildSystemPrompt(profile)).not.toContain('Come gestite');
  });

  it('ricondivisioni: commento di chi condivide e post originale', () => {
    const { text } = buildUserPrompt(
      [{ ...rec().post, authorName: 'Silvio', text: '🤯', reshare: { authorName: 'Mike', authorHeadline: 'CTO @ Callstack', text: 'Cold start 5x' } }],
      profile,
    );
    expect(text).toContain('type: repost');
    expect(text).toContain('original author relationship: lead');
  });
});
