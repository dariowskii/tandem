import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { RawPost } from './types';
import type { Suggestion } from './schema';
import { dbVersionItem } from './settings';

/**
 * - collected: raccolto dal feed, in attesa che l'utente decida (modalità manuale)
 * - pending: in coda per l'analisi
 */
export type AnalysisState = 'collected' | 'pending' | 'analyzed' | 'filtered' | 'error';
export type UserState = 'open' | 'done' | 'dismissed';

export interface PostRecord {
  urn: string;
  post: RawPost;
  state: AnalysisState;
  userState: UserState;
  suggestion?: Suggestion;
  /** Testo modificato dall'utente nel side panel. */
  editedText?: string;
  profileId?: string;
  model?: string;
  error?: string;
  analyzedAt?: number;
}

interface InteractorDB extends DBSchema {
  posts: {
    key: string;
    value: PostRecord;
    indexes: { capturedAt: number };
  };
}

let dbPromise: Promise<IDBPDatabase<InteractorDB>> | null = null;

export function db(): Promise<IDBPDatabase<InteractorDB>> {
  dbPromise ??= openDB<InteractorDB>('interactor', 1, {
    upgrade(d) {
      const store = d.createObjectStore('posts', { keyPath: 'urn' });
      store.createIndex('capturedAt', 'post.capturedAt');
    },
  });
  return dbPromise;
}

async function bump(): Promise<void> {
  await dbVersionItem.setValue((await dbVersionItem.getValue()) + 1);
}

/** Inserisce solo i post mai visti. Ritorna quelli nuovi. */
export async function insertNewPosts(posts: RawPost[], state: AnalysisState = 'pending'): Promise<RawPost[]> {
  const d = await db();
  const tx = d.transaction('posts', 'readwrite');
  const fresh: RawPost[] = [];
  for (const post of posts) {
    if (await tx.store.get(post.urn)) continue;
    await tx.store.put({ urn: post.urn, post, state, userState: 'open' });
    fresh.push(post);
  }
  await tx.done;
  if (fresh.length) await bump();
  return fresh;
}

export async function getPost(urn: string): Promise<PostRecord | undefined> {
  return (await db()).get('posts', urn);
}

export async function updatePosts(
  urns: string[],
  patch: (rec: PostRecord) => Partial<PostRecord>,
): Promise<void> {
  const d = await db();
  const tx = d.transaction('posts', 'readwrite');
  for (const urn of urns) {
    const rec = await tx.store.get(urn);
    if (rec) await tx.store.put({ ...rec, ...patch(rec) });
  }
  await tx.done;
  await bump();
}

export async function listPosts(): Promise<PostRecord[]> {
  const all = await (await db()).getAllFromIndex('posts', 'capturedAt');
  return all.reverse();
}

export async function clearAll(): Promise<void> {
  await (await db()).clear('posts');
  await bump();
}
