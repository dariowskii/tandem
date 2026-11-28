import { ConfigError } from '../providers/types';
import { embedderStatusItem, getProviderConfig, type MemorySettings } from '../settings';
import type { Embedder } from './vector';
import { t } from '@/lib/i18n';

/** Richiesta al documento offscreen (Chromium). Il campo target la distingue dagli altri messaggi. */
export interface EmbedderRequest {
  target: 'embedder';
  type: 'embed';
  model: string;
  texts: string[];
  kind: 'query' | 'passage';
}

/** Ollama: /api/embed con il base URL del provider locale (senza /v1). */
export function ollamaEmbedder(baseUrl: string, model: string, fetchImpl: typeof fetch = fetch): Embedder {
  const root = baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
  // Alcuni modelli vogliono un prefisso diverso per domanda e documento.
  const prefix = (kind: 'query' | 'passage') =>
    model.includes('nomic')
      ? kind === 'query'
        ? 'search_query: '
        : 'search_document: '
      : model.includes('embeddinggemma')
        ? kind === 'query'
          ? 'task: search result | query: '
          : 'title: none | text: '
        : '';
  return {
    id: `ollama:${model}`,
    async embed(texts, kind) {
      let res: Response;
      try {
        res = await fetchImpl(`${root}/api/embed`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model, input: texts.map((text) => prefix(kind) + text.slice(0, 2000)) }),
        });
      } catch {
        throw new ConfigError(t('errors.embedders.ollamaUnreachable', { root }));
      }
      if (res.status === 403) throw new ConfigError(t('errors.embedders.ollamaForbidden', { env: 'OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*"' }));
      if (res.status === 404) throw new ConfigError(t('errors.embedders.ollamaModelMissing', { model, command: `ollama pull ${model}` }));
      if (!res.ok) throw new Error(t('errors.embedders.ollamaHttp', { status: res.status }));
      const data = (await res.json()) as { embeddings?: number[][] };
      if (!data.embeddings?.length) throw new Error(t('errors.embedders.ollamaNoEmbedding'));
      return data.embeddings.map((v) => Float32Array.from(v));
    },
  };
}

let creating: Promise<void> | null = null;

/** Un solo documento offscreen, creato una volta anche con richieste concorrenti. */
async function ensureOffscreen(): Promise<void> {
  const offscreen = browser.offscreen;
  if (await offscreen.hasDocument()) return;
  creating ??= offscreen
    .createDocument({
      url: browser.runtime.getURL('/embedder.html'),
      reasons: ['WORKERS'],
      justification: 'Calcolo locale degli embedding per la memoria delle risposte (transformers.js).',
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}

/** Avanzamento del download dal documento offscreen (o dalla pagina di background su Firefox). */
export async function reportProgress(model: string, loaded: number, total: number): Promise<void> {
  const prev = await embedderStatusItem.getValue();
  await embedderStatusItem.setValue({ ...prev, state: loaded >= total && total > 0 ? 'ready' : 'loading', model, loaded, total, error: undefined, at: Date.now() });
}

function transformersEmbedder(model: string): Embedder {
  return {
    id: `transformers:${model}`,
    async embed(texts, kind) {
      if (import.meta.env.FIREFOX) {
        // Firefox: la background è una pagina vera, transformers.js gira qui.
        const { embedLocal } = await import('./transformers');
        const vectors = await embedLocal(model, texts, kind, (p) => void reportProgress(model, p.loaded, p.total));
        return vectors.map((v) => Float32Array.from(v));
      }
      await ensureOffscreen();
      const req: EmbedderRequest = { target: 'embedder', type: 'embed', model, texts, kind };
      const res = (await browser.runtime.sendMessage(req)) as { ok: boolean; vectors?: number[][]; error?: string } | undefined;
      if (!res?.ok || !res.vectors) throw new Error(t('errors.embedders.local', { error: res?.error ?? t('errors.embedders.noResponse') }));
      return res.vectors.map((v) => Float32Array.from(v));
    },
  };
}

export async function createEmbedder(memory: MemorySettings): Promise<Embedder> {
  if (memory.backend === 'ollama') {
    const custom = await getProviderConfig('custom');
    return ollamaEmbedder(custom.baseUrl || 'http://localhost:11434', memory.ollamaModel);
  }
  return transformersEmbedder(memory.transformersModel);
}
