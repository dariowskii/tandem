import { db, type EmbeddingRecord } from '../db';
import { logEvent } from '../queue';
import { embedderStatusItem, getActiveProfile, settingsItem } from '../settings';
import { createEmbedder } from './embedders';
import { lexicalSimilarity, type SimilarityFn } from './index';
import { interactionWeight } from './score';
import { listInteractions } from './store';
import type { Interaction } from './types';
import { ensureIndexed, hybridSimilarity, type Embedder } from './vector';
import { t } from '@/lib/i18n';

/** Le interazioni che possono diventare esempi (le stesse della ricerca lessicale). */
export function exampleCandidates(list: Interaction[], now = Date.now()): Interaction[] {
  return list.filter((i) => i.text && (i.type === 'comment' || i.type === 'repost' || i.type === 'rating') && interactionWeight(i, now) > 0);
}

let indexing: Promise<void> | null = null;

/**
 * Indicizza in background le interazioni del profilo attivo. Una sola esecuzione
 * alla volta; il primo giro scarica anche il modello (può richiedere minuti).
 */
export function indexAll(): Promise<void> {
  indexing ??= (async () => {
    const settings = await settingsItem.getValue();
    if (!settings.memory?.rag) return;
    const embedder = await createEmbedder(settings.memory);
    const profile = await getActiveProfile();
    const items = exampleCandidates(await listInteractions(profile.id));
    const status = async (patch: Parameters<typeof embedderStatusItem.setValue>[0]) => embedderStatusItem.setValue(patch);
    try {
      const prev = await embedderStatusItem.getValue();
      await status({ ...prev, state: 'indexing', model: embedder.id, indexed: 0, indexTotal: items.length, error: undefined, at: Date.now() });
      await ensureIndexed(items, embedder, (done, total) =>
        void embedderStatusItem.getValue().then((s) => status({ ...s, state: 'indexing', indexed: items.length - total + done, indexTotal: items.length, at: Date.now() })),
      );
      // Riscalda il modello (dopo un riavvio è scarico), così la prima query non va in timeout.
      await embedder.embed(['warm-up'], 'query');
      const s = await embedderStatusItem.getValue();
      await status({ ...s, state: 'ready', model: embedder.id, indexed: items.length, indexTotal: items.length, error: undefined, at: Date.now() });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const s = await embedderStatusItem.getValue();
      await status({ ...s, state: 'error', error: message, at: Date.now() });
      await logEvent('fallback', t('diagnostics.rag.indexFailed', { message }));
    }
  })().finally(() => {
    indexing = null;
  });
  return indexing;
}

async function loadIndex(items: Interaction[], embedder: Embedder): Promise<Map<string, EmbeddingRecord>> {
  const wanted = new Set(items.map((i) => i.id));
  const all = await (await db()).getAll('embeddings');
  return new Map(all.filter((r) => r.modelId === embedder.id && wanted.has(r.id)).map((r) => [r.id, r]));
}

/**
 * Similarità per la coda: ibrida (semantica + lessicale) se la RAG è attiva e
 * l'indice è pronto, altrimenti lessicale. Non calcola mai l'indice qui: se manca,
 * avvia l'indicizzazione in background e per questo giro usa la lessicale.
 */
export async function ragSimilarity(candidates: Interaction[]): Promise<SimilarityFn | undefined> {
  const settings = await settingsItem.getValue();
  if (!settings.memory?.rag || !candidates.length) return undefined;
  try {
    const embedder = await createEmbedder(settings.memory);
    const index = await loadIndex(candidates, embedder);
    if (index.size < candidates.length) void indexAll();
    if (index.size < candidates.length / 2) {
      await logEvent('fallback', t('diagnostics.rag.indexPartial', { percent: Math.round((index.size / candidates.length) * 100) }));
      return undefined;
    }
    const hybrid = hybridSimilarity(embedder, index, candidates);
    const lexical = lexicalSimilarity(candidates);
    // Al primo errore il resto del batch passa alla lessicale: niente 3 s di attesa per ogni post.
    let failed = false;
    return async (post, items) => {
      if (failed) return lexical(post, items);
      try {
        return await hybrid(post, items);
      } catch (err) {
        failed = true;
        await logEvent('fallback', t('diagnostics.rag.searchFailedWith', { message: err instanceof Error ? err.message : String(err) }));
        return lexical(post, items);
      }
    };
  } catch (err) {
    await logEvent('fallback', t('diagnostics.rag.searchFailed', { message: err instanceof Error ? err.message : String(err) }));
    return undefined;
  }
}
