import { db, type EmbeddingRecord } from '../db';
import type { RawPost } from '../types';
import { contextText, lexicalSimilarity, queryText, type SimilarityFn } from './index';
import type { Interaction } from './types';
import { t } from '@/lib/i18n';

/** Calcola gli embedding di un gruppo di testi. `kind` serve ai modelli con prefissi (e5: "query:" / "passage:"). */
export interface Embedder {
  /** Identifica modello e backend: se cambia, l'indice va ricalcolato. */
  id: string;
  embed(texts: string[], kind: 'query' | 'passage'): Promise<Float32Array[]>;
}

/** Normalizza e quantizza a int8: 4 volte meno spazio, errore trascurabile sul coseno. */
export function quantize(v: ArrayLike<number>): { vec: Int8Array; scale: number } {
  let norm = 0;
  for (let i = 0; i < v.length; i++) norm += v[i]! * v[i]!;
  norm = Math.sqrt(norm) || 1;
  let max = 0;
  for (let i = 0; i < v.length; i++) max = Math.max(max, Math.abs(v[i]! / norm));
  const scale = max / 127 || 1;
  const vec = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) vec[i] = Math.round(v[i]! / norm / scale);
  return { vec, scale };
}

/** Coseno approssimato tra due vettori quantizzati (già normalizzati). */
export function cosine(a: { vec: Int8Array; scale: number }, b: { vec: Int8Array; scale: number }): number {
  if (a.vec.length !== b.vec.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.vec.length; i++) dot += a.vec[i]! * b.vec[i]!;
  return dot * a.scale * b.scale;
}

const BATCH = 16;

/**
 * Aggiorna l'indice: calcola gli embedding mancanti o fatti con un altro modello.
 * Ritorna i vettori pronti per gli id richiesti.
 */
export async function ensureIndexed(
  items: Interaction[],
  embedder: Embedder,
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, EmbeddingRecord>> {
  const d = await db();
  const out = new Map<string, EmbeddingRecord>();
  const missing: Interaction[] = [];
  for (const i of items) {
    const rec = await d.get('embeddings', i.id);
    if (rec && rec.modelId === embedder.id) out.set(i.id, rec);
    else missing.push(i);
  }
  for (let start = 0; start < missing.length; start += BATCH) {
    const chunk = missing.slice(start, start + BATCH);
    const vectors = await embedder.embed(chunk.map(contextText), 'passage');
    const tx = d.transaction('embeddings', 'readwrite');
    chunk.forEach((i, k) => {
      const v = vectors[k];
      if (!v) return;
      const rec: EmbeddingRecord = { id: i.id, modelId: embedder.id, dims: v.length, ...quantize(v) };
      out.set(i.id, rec);
      void tx.store.put(rec);
    });
    await tx.done;
    onProgress?.(Math.min(missing.length, start + BATCH), missing.length);
  }
  return out;
}

/** Stato dell'indice per le impostazioni: quante interazioni hanno un vettore del modello attuale. */
export async function indexStatus(items: Interaction[], modelId: string): Promise<{ indexed: number; total: number }> {
  const ready = new Set((await (await db()).getAll('embeddings')).filter((r) => r.modelId === modelId).map((r) => r.id));
  return { indexed: items.filter((i) => ready.has(i.id)).length, total: items.length };
}

export async function clearEmbeddings(): Promise<void> {
  await (await db()).clear('embeddings');
}

/** Rifiuta se la promessa non si risolve in tempo. */
export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(t('errors.vector.timeout', { label, seconds: ms / 1000 }))), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

/**
 * Similarità ibrida: 70% semantica (coseno) + 30% lessicale (BM25 normalizzato).
 * La parte lessicale tiene conto di nomi propri e sigle che i modelli piccoli confondono.
 */
export function hybridSimilarity(embedder: Embedder, index: Map<string, EmbeddingRecord>, candidates: Interaction[], timeoutMs = 3000): SimilarityFn {
  const lexical = lexicalSimilarity(candidates);
  return async (post: RawPost, items: Interaction[]) => {
    const [q] = await withTimeout(embedder.embed([queryText(post)], 'query'), timeoutMs, 'Embedding');
    const query = quantize(q!);
    const lex = await lexical(post, items);
    const maxLex = Math.max(0, ...lex.values()) || 1;
    const out = new Map<string, number>();
    for (const i of items) {
      const rec = index.get(i.id);
      const sem = rec ? Math.max(0, cosine(query, rec)) : 0;
      const score = 0.7 * sem + 0.3 * ((lex.get(i.id) ?? 0) / maxLex);
      if (score > 0) out.set(i.id, score);
    }
    return out;
  };
}
