import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { RawPost } from '@/lib/types';

const analyze = vi.fn();
vi.mock('@/lib/providers', async () => {
  const actual = await vi.importActual<typeof import('@/lib/providers/types')>('@/lib/providers/types');
  return { createProvider: () => ({ analyze, testConnection: vi.fn() }), RetryableError: actual.RetryableError, ConfigError: actual.ConfigError };
});

const { clearAll, getPost, insertNewPosts, updatePosts } = await import('@/lib/db');
const { enqueue, flush, inflightItem, queueItem, reconcile, retryAll, unblockQueue, backoffItem, STALE_INFLIGHT_MS } = await import('@/lib/queue');
const { settingsItem, secretsItem, DEFAULT_SETTINGS } = await import('@/lib/settings');
const { ConfigError, RetryableError } = await import('@/lib/providers/types');

const post = (n: number): RawPost => ({
  urn: `urn:li:activity:${n}`,
  url: `https://www.linkedin.com/feed/update/urn:li:activity:${n}/`,
  hasRealUrn: true,
  authorName: `Autore ${n}`,
  text: `Testo del post numero ${n}`,
  isPromoted: false,
  capturedAt: n,
});

const suggestionFor = (urn: string) => ({
  postId: urn,
  relevance: 80,
  action: 'react',
  reaction: 'like',
  commentDraft: null,
  repostText: null,
  reason: 'ok',
});

beforeEach(async () => {
  fakeBrowser.reset();
  analyze.mockReset();
  await clearAll();
  await settingsItem.setValue({ ...DEFAULT_SETTINGS, batchSize: 2 });
  await secretsItem.setValue({ anthropic: 'k' });
});

describe('queue', () => {
  it('analizza a batch e salva i suggerimenti', async () => {
    const posts = [post(1), post(2), post(3)];
    await insertNewPosts(posts);
    await enqueue(posts.map((p) => p.urn));
    analyze.mockImplementation(async (batch: RawPost[]) => ({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' }));

    await flush();

    expect(analyze).toHaveBeenCalledTimes(2);
    expect(analyze.mock.calls[0]![0]).toHaveLength(2);
    expect((await getPost(post(3).urn))?.state).toBe('analyzed');
    expect(await queueItem.getValue()).toEqual([]);
    expect(await inflightItem.getValue()).toBeNull();
  });

  it('su errore ritentabile rimette il batch in testa e attende', async () => {
    await insertNewPosts([post(1)]);
    await enqueue([post(1).urn]);
    analyze.mockRejectedValueOnce(new RetryableError('rate limit', 60_000));

    await flush();
    expect(await queueItem.getValue()).toEqual([post(1).urn]);
    expect((await getPost(post(1).urn))?.state).toBe('pending');

    // Durante il backoff non riprova.
    await flush();
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('su errore definitivo marca i post in errore', async () => {
    await insertNewPosts([post(1)]);
    await enqueue([post(1).urn]);
    analyze.mockRejectedValueOnce(new Error('API key non valida'));
    await flush();
    expect(await getPost(post(1).urn)).toMatchObject({ state: 'error', error: 'API key non valida' });
  });

  it('riprende un batch rimasto in volo da un worker terminato', async () => {
    await insertNewPosts([post(1)]);
    await inflightItem.setValue({ urns: [post(1).urn], startedAt: 0 });
    analyze.mockImplementation(async (batch: RawPost[]) => ({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' }));

    await flush(() => STALE_INFLIGHT_MS - 1);
    expect(analyze).not.toHaveBeenCalled();

    await flush(() => STALE_INFLIGHT_MS + 1);
    expect(analyze).toHaveBeenCalledTimes(1);
    expect((await getPost(post(1).urn))?.state).toBe('analyzed');
  });

  it('non reinserisce post già visti', async () => {
    expect(await insertNewPosts([post(1)])).toHaveLength(1);
    expect(await insertNewPosts([post(1), post(2)])).toHaveLength(1);
  });

  it('errore di configurazione: i post restano in coda e la coda va in pausa', async () => {
    await insertNewPosts([post(1)]);
    await enqueue([post(1).urn]);
    analyze.mockRejectedValueOnce(new ConfigError('API key mancante'));
    await flush();
    expect((await getPost(post(1).urn))?.state).toBe('pending');
    expect(await queueItem.getValue()).toEqual([post(1).urn]);

    await flush();
    expect(analyze).toHaveBeenCalledTimes(1);

    analyze.mockImplementation(async (batch: RawPost[]) => ({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' }));
    await retryAll();
    await flush();
    expect((await getPost(post(1).urn))?.state).toBe('analyzed');
  });

  it('i post accodati durante un batch non vanno persi', async () => {
    await insertNewPosts([post(1), post(2), post(3)]);
    await enqueue([post(1).urn, post(2).urn]);
    let release!: () => void;
    analyze.mockImplementationOnce(
      (batch: RawPost[]) =>
        new Promise((resolve) => {
          release = () => resolve({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' });
        }),
    );
    analyze.mockImplementation(async (batch: RawPost[]) => ({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' }));
    const running = flush();
    await vi.waitFor(() => expect(analyze).toHaveBeenCalledTimes(1));
    await enqueue([post(3).urn]);
    release();
    await running;
    expect((await getPost(post(3).urn))?.state).toBe('analyzed');
  });

  it('retryAll rimette in coda i post in errore', async () => {
    await insertNewPosts([post(1)]);
    await enqueue([post(1).urn]);
    analyze.mockRejectedValueOnce(new Error('boom'));
    await flush();
    expect((await getPost(post(1).urn))?.state).toBe('error');
    await retryAll();
    expect(await queueItem.getValue()).toEqual([post(1).urn]);
  });

  it('recupera i post "pending" rimasti fuori dalla coda', async () => {
    await insertNewPosts([post(1), post(2)]);
    // Simula una coda persa: i post sono pending ma la coda è vuota.
    await queueItem.setValue([]);
    analyze.mockImplementation(async (batch: RawPost[]) => ({ suggestions: batch.map((p) => suggestionFor(p.urn)), model: 'm' }));
    await flush();
    expect((await getPost(post(1).urn))?.state).toBe('analyzed');
    expect((await getPost(post(2).urn))?.state).toBe('analyzed');
  });

  it('i post solo raccolti non vengono recuperati come orfani', async () => {
    await insertNewPosts([post(1)], 'collected');
    expect(await reconcile()).toBe(0);
  });

  it('lo sblocco azzera pausa e batch in volo', async () => {
    await insertNewPosts([post(1)]);
    await backoffItem.setValue({ until: Number.MAX_SAFE_INTEGER, attempt: 0 });
    await inflightItem.setValue({ urns: [post(1).urn], startedAt: Date.now() });
    await queueItem.setValue([]);
    await unblockQueue();
    expect(await inflightItem.getValue()).toBeNull();
    expect((await backoffItem.getValue()).until).toBe(0);
    expect(await queueItem.getValue()).toEqual([post(1).urn]);
    void updatePosts;
  });
});
