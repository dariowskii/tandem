import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { clearAll, clearMemory, insertNewPosts, updatePosts } from '@/lib/db';
import { setLanguage } from '@/lib/i18n';
import { emptyModel, getModel, predict, rulesFrom, update } from '@/lib/memory/preference';
import { listInteractions } from '@/lib/memory/store';
import { styleFeatures } from '@/lib/memory/style';
import { rateReply, styleRulesFor } from '@/lib/memory/training';
import { normalizeProfile } from '@/lib/profiles';
import { buildSystemPrompt } from '@/lib/providers/prompt';
import { parseVariants } from '@/lib/schema';

beforeEach(async () => {
  fakeBrowser.reset();
  await clearAll();
  await clearMemory();
});

describe('caratteristiche di stile', () => {
  it('lunghezza, domanda, emoji, relazione × stile', () => {
    const f = styleFeatures('Come avete gestito la migrazione? 🚀', { style: 'question', relation: 'lead' });
    expect(f).toMatchObject({ len_short: 1, question: 1, emoji: 1, style_question: 1, 'lead:question': 1 });
  });
});

describe('modello di preferenze', () => {
  it('impara che l’utente ama le domande e odia i complimenti generici', () => {
    let m = emptyModel();
    for (let i = 0; i < 40; i++) {
      m = update(m, styleFeatures('Che latenza misurate in produzione?', { style: 'question', relation: 'lead' }), true, 2);
      m = update(m, styleFeatures('Complimenti, bellissimo post!', { style: 'praise' }), false);
    }
    expect(predict(m, styleFeatures('Come gestite i retry?', { style: 'question' }))).toBeGreaterThan(0.7);
    expect(predict(m, styleFeatures('Bravissimi, complimenti!', { style: 'praise' }))).toBeLessThan(0.3);
    setLanguage('it');
    const rules = rulesFrom(m).map((r) => r.label);
    expect(rules).toContain('Ami chiudere con una domanda');
    expect(rules).toContain('Scarti i complimenti generici');
  });

  it('niente regole con pochi campioni', () => {
    const m = update(emptyModel(), { question: 1 }, true);
    expect(rulesFrom(m)).toEqual([]);
  });

  it('le regole entrano nel prompt di sistema', () => {
    const system = buildSystemPrompt({ ...normalizeProfile({ id: 'p', name: 'x' }), styleRules: ['Never write generic praise or compliments.'] });
    expect(system).toContain('What the user likes');
    expect(system).toContain('Never write generic praise');
  });
});

describe('allenamento', () => {
  it('una valutazione registra l’interazione e aggiorna il modello', async () => {
    const post = { urn: 'urn:li:activity:9', url: '', hasRealUrn: true, authorName: 'Giulia', text: 'Backend a eventi', isPromoted: false, capturedAt: 0 };
    await insertNewPosts([post]);
    await updatePosts([post.urn], () => ({
      state: 'analyzed',
      suggestion: { postId: post.urn, relevance: 80, action: 'comment', reaction: 'like', commentDraft: 'x', repostText: null, reason: 'r', audience: 'lead', leadSignal: null, postTopics: [], postSentiment: null, style: 'question' },
    }));
    await rateReply({ urn: post.urn, text: 'Come gestite l’idempotenza?', style: 'question', liked: true, stars: 5 });
    await rateReply({ urn: post.urn, text: 'Come gestite l’idempotenza?', style: 'question', liked: true, stars: 4 });
    const ratings = await listInteractions('default', ['rating']);
    expect(ratings).toHaveLength(1);
    expect(ratings[0]!.rating).toEqual({ liked: true, stars: 4 });
    const model = await getModel('default');
    expect(model.samples).toBe(2);
    expect(model.weights.question).toBeGreaterThan(0);
    expect(await styleRulesFor('default')).toEqual([]);
  });

  it('parsing delle varianti: massimo 3, niente duplicati né post sconosciuti', () => {
    const out = parseVariants(
      { posts: [
        { postId: 'p1', variants: [{ text: 'Come mai?', style: 'question' }, { text: 'come  mai?', style: 'question' }, { text: 'Insight', style: 'insight' }, { text: 'Storia', style: 'story' }, { text: 'Extra', style: 'praise' }] },
        { postId: 'zz', variants: [{ text: 'no', style: null }] },
      ] },
      new Set(['p1']),
    );
    expect(out.get('p1')!.map((v) => v.text)).toEqual(['Come mai?', 'Insight', 'Storia']);
    expect(out.has('zz')).toBe(false);
  });
});
