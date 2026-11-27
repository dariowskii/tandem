/**
 * Embedding locali con transformers.js (ONNX in WebAssembly).
 * Gira solo in una pagina dell'estensione: offscreen document su Chromium,
 * background page su Firefox. Mai nel service worker.
 */
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export interface LoadProgress {
  file?: string;
  loaded: number;
  total: number;
}

let current: { model: string; pipe: Promise<FeatureExtractionPipeline> } | null = null;

function configure() {
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string; numThreads?: number; proxy?: boolean } };
  onnx.wasm ??= {};
  // WASM incluso nel pacchetto (niente codice remoto) e un solo thread: nelle pagine
  // dell'estensione non c'è cross-origin isolation per SharedArrayBuffer.
  onnx.wasm.wasmPaths = browser.runtime.getURL('/ort/' as never);
  onnx.wasm.numThreads = 1;
  onnx.wasm.proxy = false;
}

/** Prefissi richiesti da alcune famiglie di modelli. */
export function prefixFor(model: string, kind: 'query' | 'passage'): string {
  const m = model.toLowerCase();
  if (m.includes('e5')) return kind === 'query' ? 'query: ' : 'passage: ';
  if (m.includes('nomic')) return kind === 'query' ? 'search_query: ' : 'search_document: ';
  return '';
}

function load(model: string, onProgress?: (p: LoadProgress) => void): Promise<FeatureExtractionPipeline> {
  if (current?.model === model) return current.pipe;
  configure();
  const files = new Map<string, { loaded: number; total: number }>();
  const pipe = pipeline('feature-extraction', model, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: (e: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (e.status !== 'progress' || !e.file) return;
      files.set(e.file, { loaded: e.loaded ?? 0, total: e.total ?? 0 });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      onProgress?.({ file: e.file, loaded, total });
    },
  }) as Promise<FeatureExtractionPipeline>;
  current = { model, pipe };
  // Un caricamento fallito non deve restare in cache.
  pipe.catch(() => {
    if (current?.pipe === pipe) current = null;
  });
  return pipe;
}

export async function embedLocal(model: string, texts: string[], kind: 'query' | 'passage', onProgress?: (p: LoadProgress) => void): Promise<number[][]> {
  const extractor = await load(model, onProgress);
  const prefix = prefixFor(model, kind);
  const output = await extractor(
    texts.map((t) => prefix + t.slice(0, 2000)),
    { pooling: 'mean', normalize: true },
  );
  return output.tolist() as number[][];
}
