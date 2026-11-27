import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { answersItem, pickExamples, recordAnswer, type SavedAnswer } from '@/lib/answers';
import type { PostRecord } from '@/lib/db';
import { normalizeProfile, RelationsSchema } from '@/lib/profiles';
import { buildSystemPrompt, buildUserPrompt } from '@/lib/providers/prompt';

const profile = normalizeProfile({ id: 'p1', name: 'Azienda', relations: RelationsSchema.parse({ targetRoles: ['CTO'] }) });

const rec = (over: Partial<PostRecord['post']> = {}): PostRecord => ({
  urn: 'urn:li:activity:1',
  state: 'analyzed',
  userState: 'open',
  post: { urn: 'urn:li:activity:1', url: '', hasRealUrn: true, authorName: 'Giulia', authorHeadline: 'CTO @ Fintech', text: 'Abbiamo migrato a eventi', isPromoted: false, capturedAt: 0, ...over },
  suggestion: { postId: 'urn:li:activity:1', relevance: 90, action: 'comment', reaction: 'like', commentDraft: 'Bozza AI', repostText: null, reason: 'r', audience: 'lead', leadSignal: null },
});

beforeEach(() => fakeBrowser.reset());

describe('libreria delle risposte', () => {
  it('salva contesto, relazione e se è stata modificata', async () => {
    const a = (await recordAnswer(rec(), 'Domanda specifica sul vostro outbox', 'used', profile))!;
    expect(a).toMatchObject({ kind: 'comment', source: 'used', edited: true, usedCount: 1, context: { author: 'Giulia', relation: 'lead' } });
    const b = (await recordAnswer(rec(), 'Bozza AI', 'used', profile))!;
    expect(b.edited).toBe(false);
  });

  it('non duplica: conta gli usi e promuove a esempio se salvata a mano', async () => {
    await recordAnswer(rec(), 'Ottimo punto!', 'used', profile);
    await recordAnswer(rec(), '  ottimo   punto! ', 'used', profile);
    await recordAnswer(rec(), 'Ottimo punto!', 'curated', profile);
    const list = await answersItem.getValue();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ usedCount: 2, source: 'curated' });
  });

  it('gli esempi privilegiano quelli salvati a mano e scritti dall’utente', () => {
    const base = { kind: 'comment', usedCount: 1, createdAt: 0, updatedAt: 0, profileId: 'p1', context: { author: 'x', relation: 'other', excerpt: '' } } as const;
    const answers: SavedAnswer[] = [
      { ...base, id: '1', text: 'usata', source: 'used', edited: false },
      { ...base, id: '2', text: 'curata', source: 'curated', edited: false },
      { ...base, id: '3', text: 'modificata', source: 'used', edited: true },
      { ...base, id: '4', text: 'altro profilo', source: 'curated', edited: true, profileId: 'p2' },
    ];
    expect(pickExamples(answers, 'p1').map((a) => a.id)).toEqual(['2', '3', '1']);
  });

  it('gli esempi entrano nel prompt con il loro contesto', async () => {
    const a = (await recordAnswer(rec(), 'Come gestite l’idempotenza?', 'curated', profile))!;
    const system = buildSystemPrompt({ ...profile, library: [a] });
    expect(system).toContain('User wrote: "Come gestite l’idempotenza?"');
    expect(system).toContain('[lead]');
  });
});

describe('prompt per le ricondivisioni', () => {
  it('distingue commento di chi condivide e post originale', () => {
    const { text } = buildUserPrompt(
      [{ ...rec().post, authorName: 'Silvio', text: '🤯', reshare: { authorName: 'Mike', authorHeadline: 'CTO @ Callstack', text: 'Cold start 5x' } }],
      profile,
    );
    expect(text).toContain('type: repost');
    expect(text).toContain('--- sharer comment ---\n🤯');
    expect(text).toContain('original author relationship: lead');
    expect(text).toContain('--- original post ---\nCold start 5x');
  });
});
