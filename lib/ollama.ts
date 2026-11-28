/** Un modello installato in Ollama, come lo riporta /api/tags. */
export interface OllamaModel {
  name: string;
  /** Dimensione su disco, in byte. */
  size: number;
  family: string;
  parameterSize: string;
  /** Modello per gli embedding (non per la chat), dedotto dal nome e dalla famiglia. */
  embedding: boolean;
}

const EMBED_RE = /embed|bge|nomic|minilm|e5[-:]|gte|mxbai|arctic|snowflake|paraphrase|granite-embedding/i;
const EMBED_FAMILIES = new Set(['bert', 'nomic-bert', 'xlm-roberta', 'jina-bert-v2']);

export function isEmbeddingModel(name: string, family = ''): boolean {
  return EMBED_RE.test(name) || EMBED_FAMILIES.has(family.toLowerCase());
}

/** Radice del server Ollama dal base URL compatibile OpenAI (http://localhost:11434/v1 → http://localhost:11434). */
export function ollamaRoot(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
}

interface TagsResponse {
  models?: { name?: string; model?: string; size?: number; details?: { family?: string; families?: string[]; parameter_size?: string } }[];
}

/** Converte la risposta di /api/tags; i nomi «:latest» si accorciano come li scrive l'utente. */
export function parseTags(data: TagsResponse): OllamaModel[] {
  return (data.models ?? [])
    .map((m) => {
      const name = (m.name ?? m.model ?? '').replace(/:latest$/, '');
      const family = m.details?.family ?? m.details?.families?.[0] ?? '';
      return { name, size: m.size ?? 0, family, parameterSize: m.details?.parameter_size ?? '', embedding: isEmbeddingModel(name, family) };
    })
    .filter((m) => m.name)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Modelli installati nell'Ollama locale. Va chiamato dal background (lì le richieste a localhost non hanno l'header Origin). */
export async function listOllamaModels(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<OllamaModel[]> {
  const res = await fetchImpl(`${ollamaRoot(baseUrl)}/api/tags`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseTags((await res.json()) as TagsResponse);
}
