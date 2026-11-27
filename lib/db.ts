import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { RawPost } from './types';
import type { Interaction } from './memory/types';
import type { ProfileSynthesis, Suggestion } from './schema';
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
  /** Bozza tradotta nella lingua del post (da «Traduci»): `from` è la bozza di partenza. */
  translation?: { text: string; lang: string; language: string; from: string };
  profileId?: string;
  model?: string;
  error?: string;
  analyzedAt?: number;
  /** Varianti generate per l'allenamento (stili diversi dalla bozza principale). */
  variants?: { text: string; style: string | null }[];
}

/** Vettore di embedding quantizzato int8 per un'interazione (RAG opzionale). */
export interface EmbeddingRecord {
  id: string;
  modelId: string;
  dims: number;
  vec: Int8Array;
  scale: number;
}

/** Sintesi AI del profilo utente (tab "Tu"). */
export interface ProfileSnapshot {
  profileId: string;
  at: number;
  basedOn: number;
  data: ProfileSynthesis;
}

interface TandemDB extends DBSchema {
  posts: {
    key: string;
    value: PostRecord;
    indexes: { capturedAt: number };
  };
  interactions: {
    key: string;
    value: Interaction;
    indexes: { byProfile: [string, number]; type: string; urn: string };
  };
  embeddings: {
    key: string;
    value: EmbeddingRecord;
  };
  profileSnapshots: {
    key: string;
    value: ProfileSnapshot;
  };
}

let dbPromise: Promise<IDBPDatabase<TandemDB>> | null = null;

export function db(): Promise<IDBPDatabase<TandemDB>> {
  // Il database si chiama ancora «interactor», il vecchio nome del progetto: rinominarlo perderebbe i dati salvati.
  dbPromise ??= openDB<TandemDB>('interactor', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        const store = d.createObjectStore('posts', { keyPath: 'urn' });
        store.createIndex('capturedAt', 'post.capturedAt');
      }
      if (oldVersion < 2) {
        // v2: memoria personale (interazioni, embedding, sintesi del profilo).
        const interactions = d.createObjectStore('interactions', { keyPath: 'id' });
        interactions.createIndex('byProfile', ['profileId', 'at']);
        interactions.createIndex('type', 'type');
        interactions.createIndex('urn', 'urn');
        d.createObjectStore('embeddings', { keyPath: 'id' });
        d.createObjectStore('profileSnapshots', { keyPath: 'profileId' });
      }
    },
  });
  return dbPromise;
}

export async function bump(): Promise<void> {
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

export async function getSnapshot(profileId: string): Promise<ProfileSnapshot | undefined> {
  return (await db()).get('profileSnapshots', profileId);
}

export async function putSnapshot(snapshot: ProfileSnapshot): Promise<void> {
  await (await db()).put('profileSnapshots', snapshot);
  await bump();
}

/**
 * Elimina i post raccolti e mai analizzati più vecchi di `maxAgeMs` (dalla
 * cattura). Non tocca post in coda, analizzati, filtrati o già gestiti.
 * Ritorna quanti ne ha eliminati.
 */
export async function purgeCollected(maxAgeMs: number, now = Date.now()): Promise<number> {
  if (maxAgeMs <= 0) return 0;
  const d = await db();
  const tx = d.transaction('posts', 'readwrite');
  const range = IDBKeyRange.upperBound(now - maxAgeMs);
  let removed = 0;
  for (let cursor = await tx.store.index('capturedAt').openCursor(range); cursor; cursor = await cursor.continue()) {
    if (cursor.value.state === 'collected' && cursor.value.userState === 'open') {
      await cursor.delete();
      removed++;
    }
  }
  await tx.done;
  if (removed) await bump();
  return removed;
}

export async function listPosts(): Promise<PostRecord[]> {
  const all = await (await db()).getAllFromIndex('posts', 'capturedAt');
  return all.reverse();
}

export async function clearAll(): Promise<void> {
  await (await db()).clear('posts');
  await bump();
}

/** Svuota la memoria personale (interazioni, vettori, sintesi). */
export async function clearMemory(): Promise<void> {
  const d = await db();
  await Promise.all([d.clear('interactions'), d.clear('embeddings'), d.clear('profileSnapshots')]);
  await bump();
}
