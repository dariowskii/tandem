import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { clearMemory, db } from '@/lib/db';
import { ollamaEmbedder } from '@/lib/memory/embedders';
import type { Interaction } from '@/lib/memory/types';
import { cosine, ensureIndexed, hybridSimilarity, quantize, withTimeout, type Embedder } from '@/lib/memory/vector';
import { ConfigError } from '@/lib/providers/types';
import type { RawPost } from '@/lib/types';

/** Embedder finto e deterministico: conta parole chiave su pochi assi tematici. */
const AXES = [['dotnet', '.net', 'backend', 'microservizi'], ['flutter', 'mobile', 'app'], ['ai', 'agenti', 'llm'], ['team', 'leadership']];
function fakeEmbedder(id = 'fake:v1', calls: string[][] = []): Embedder {
  return {
    id,
    async embed(texts) {
      calls.push(texts);
      return texts.map((t) => {
        const low = t.toLowerCase();
        return Float32Array.from([...AXES.map((words) => words.filter((w) => low.includes(w)).length), 0.01]);
      });
    },
  };
}

const interaction = (id: string, excerpt: string, text = 'risposta'): Interaction => ({
  id,
  urn: `urn:${id}`,
  profileId: 'p',
  type: 'comment',
  at: Date.now(),
  updatedAt: Date.now(),
  usedCount: 0,
  text,
  origin: 'handwritten',
  context: { author: 'A', relation: 'other', topics: [], excerpt },
});

const post = (text: string): RawPost => ({ urn: 'urn:new', url: '', hasRealUrn: true, authorName: 'Z', text, isPromoted: false, capturedAt: 0 });

beforeEach(async () => {
  fakeBrowser.reset();
  await clearMemory();
});

describe('quantizzazione int8', () => {
  it('errore sul coseno sotto 0,02', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let t = 0; t < 50; t++) {
      const a = Array.from({ length: 384 }, rand);
      const b = a.map((x) => x + rand() * 0.8);
      const na = Math.hypot(...a);
      const nb = Math.hypot(...b);
      const exact = a.reduce((s, x, i) => s + x * b[i]!, 0) / (na * nb);
      expect(Math.abs(cosine(quantize(a), quantize(b)) - exact)).toBeLessThan(0.02);
    }
  });

  it('dimensioni diverse danno similarità zero', () => {
    expect(cosine(quantize([1, 0]), quantize([1, 0, 0]))).toBe(0);
  });
});

describe('indice vettoriale', () => {
  it('calcola solo i vettori mancanti e ricalcola se cambia il modello', async () => {
    const items = [interaction('a', 'Migrazione backend .NET'), interaction('b', 'App Flutter')];
    const calls: string[][] = [];
    await ensureIndexed(items, fakeEmbedder('fake:v1', calls));
    await ensureIndexed(items, fakeEmbedder('fake:v1', calls));
    expect(calls.flat()).toHaveLength(2);
    const index = await ensureIndexed(items, fakeEmbedder('fake:v2', calls));
    expect(calls.flat()).toHaveLength(4);
    expect(index.get('a')).toMatchObject({ modelId: 'fake:v2', dims: 5 });
    expect((await (await db()).get('embeddings', 'a'))?.vec).toBeInstanceOf(Int8Array);
  });

  it('la similarità ibrida trova il post semanticamente vicino anche senza parole in comune', async () => {
    const items = [interaction('net', 'Microservizi e backend'), interaction('fl', 'Nuova app mobile'), interaction('ai', 'Agenti LLM in produzione')];
    const embedder = fakeEmbedder();
    const index = await ensureIndexed(items, embedder);
    const sim = await hybridSimilarity(embedder, index, items)(post('Il nostro .NET ora è più veloce'), items);
    const best = [...sim.entries()].sort((a, b) => b[1] - a[1])[0]!;
    expect(best[0]).toBe('net');
  });

  it('timeout sull’embedding della query', async () => {
    await expect(withTimeout(new Promise(() => {}), 20, 'Embedding')).rejects.toThrow('nessuna risposta');
  });
});

describe('embedder Ollama', () => {
  const fetchWith = (status: number, body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('usa /api/embed senza /v1 e il prefisso di nomic', async () => {
    let sent: { url: string; body: { model: string; input: string[] } } | null = null;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      sent = { url, body: JSON.parse(init.body as string) };
      return new Response(JSON.stringify({ embeddings: [[1, 2, 3]] }));
    }) as unknown as typeof fetch;
    const [v] = await ollamaEmbedder('http://localhost:11434/v1/', 'nomic-embed-text', fetchImpl).embed(['ciao'], 'query');
    expect(sent!.url).toBe('http://localhost:11434/api/embed');
    expect(sent!.body.input).toEqual(['search_query: ciao']);
    expect(Array.from(v!)).toEqual([1, 2, 3]);
  });

  it('403 e 404 diventano errori di configurazione comprensibili', async () => {
    await expect(ollamaEmbedder('http://localhost:11434', 'x', fetchWith(403)).embed(['a'], 'query')).rejects.toThrow(/OLLAMA_ORIGINS/);
    const err = await ollamaEmbedder('http://localhost:11434', 'bge-m3', fetchWith(404)).embed(['a'], 'query').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConfigError);
    expect((err as Error).message).toContain('ollama pull bge-m3');
  });
});

describe('ripiego della RAG', async () => {
  const { ragSimilarity } = await import('@/lib/memory/rag');
  const { settingsItem, DEFAULT_SETTINGS, DEFAULT_MEMORY } = await import('@/lib/settings');
  const { queueLogItem } = await import('@/lib/queue');

  it('spenta: nessuna similarità semantica (resta la lessicale)', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, memory: { ...DEFAULT_MEMORY, rag: false } });
    expect(await ragSimilarity([interaction('a', 'x')])).toBeUndefined();
  });

  it('indice incompleto: lessicale per questo giro, con evento in diagnostica', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, memory: { ...DEFAULT_MEMORY, rag: true, backend: 'ollama' } });
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new TypeError('offline');
    }) as typeof fetch;
    try {
      expect(await ragSimilarity([interaction('a', 'x'), interaction('b', 'y')])).toBeUndefined();
      expect((await queueLogItem.getValue())[0]?.kind).toBe('fallback');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('embedder che fallisce a metà: risponde la lessicale', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, memory: { ...DEFAULT_MEMORY, rag: true, backend: 'ollama', ollamaModel: 'm' } });
    const items = [interaction('net', 'Migrazione backend .NET'), interaction('fl', 'App Flutter')];
    await ensureIndexed(items, fakeEmbedder('ollama:m'));
    const original = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    try {
      const sim = await ragSimilarity(items);
      expect(sim).toBeDefined();
      const scores = await sim!(post('Migrazione backend completata'), items);
      expect(scores.get('net')).toBeGreaterThan(0);
      expect((await queueLogItem.getValue())[0]?.detail).toMatch(/lessicali/);
    } finally {
      globalThis.fetch = original;
    }
  });
});
