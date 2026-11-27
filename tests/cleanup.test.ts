import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { clearAll, insertNewPosts, listPosts, purgeCollected, updatePosts } from '@/lib/db';
import type { RawPost } from '@/lib/types';

const HOUR = 3_600_000;
const now = Date.now();
const post = (urn: string, ageHours: number): RawPost => ({ urn, url: '', hasRealUrn: true, authorName: 'A', text: 'testo', isPromoted: false, capturedAt: now - ageHours * HOUR });

beforeEach(async () => {
  fakeBrowser.reset();
  await clearAll();
});

describe('pulizia dei raccolti', () => {
  it('elimina solo i raccolti aperti più vecchi del limite', async () => {
    await insertNewPosts([post('old', 30), post('fresh', 2)], 'collected');
    await insertNewPosts([post('queued', 40)], 'pending');
    await insertNewPosts([post('done', 40)], 'collected');
    await updatePosts(['done'], () => ({ userState: 'dismissed' }));
    expect(await purgeCollected(24 * HOUR, now)).toBe(1);
    expect((await listPosts()).map((r) => r.urn).sort()).toEqual(['done', 'fresh', 'queued']);
  });

  it('0 ore = mai', async () => {
    await insertNewPosts([post('old', 1000)], 'collected');
    expect(await purgeCollected(0, now)).toBe(0);
    expect(await listPosts()).toHaveLength(1);
  });
});
