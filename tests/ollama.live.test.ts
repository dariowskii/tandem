// @vitest-environment node
// Prova con un Ollama vero (non parte nella suite normale):
//   OLLAMA_MODEL=embeddinggemma-2 npx vitest run tests/ollama.live.test.ts
import { describe, expect, it } from 'vitest';
import type { EmbeddingRecord } from '@/lib/db';
import { ollamaEmbedder } from '@/lib/memory/embedders';
import type { Interaction } from '@/lib/memory/types';
import { cosine, hybridSimilarity, quantize } from '@/lib/memory/vector';
import type { RawPost } from '@/lib/types';

const MODEL = process.env.OLLAMA_MODEL;
const BASE = process.env.OLLAMA_URL ?? 'http://localhost:11434/v1';

const reply = (id: string, text: string, excerpt: string, topics: string[]): Interaction =>
  ({
    id,
    urn: `urn:li:activity:${id}`,
    profileId: 'p',
    type: 'comment',
    at: Date.now(),
    updatedAt: Date.now(),
    usedCount: 1,
    text,
    origin: 'handwritten',
    context: { author: 'Autore', relation: 'other', topics, excerpt },
  }) as Interaction;

const candidates = [
  reply('kafka', 'Come gestite i messaggi ripetuti quando un consumer fa retry? Da noi le chiavi di idempotenza hanno salvato la contabilità.', 'Abbiamo migrato gli ordini su Kafka e i consumer ora scalano.', ['eventi', 'kafka']),
  reply('hiring', 'Cercare junior con 5 anni di esperienza è il modo migliore per non trovare nessuno.', 'Assumiamo sviluppatori junior .NET con almeno 5 anni di esperienza.', ['recruiting']),
  reply('flutter', 'Le animazioni implicite di Flutter bastano nel 90% dei casi, il resto è vanità.', 'Il nostro nuovo onboarding animato in Flutter.', ['flutter', 'ui']),
  reply('ai', 'Un agente che risponde in 3 secondi non serve se poi devo rileggere tutto: la verifica resta umana.', 'Gli agenti AI scrivono già metà dei nostri ticket.', ['ai']),
];

const post = {
  urn: 'urn:li:activity:999',
  authorName: 'Giulia',
  text: 'Il nostro sistema a eventi registrava lo stesso pagamento due volte quando il servizio si riavviava. Abbiamo aggiunto una tabella di deduplica e il problema è sparito.',
  capturedAt: Date.now(),
} as unknown as RawPost;

describe.skipIf(!MODEL)(`ricerca semantica con Ollama (${MODEL})`, () => {
  const embedder = ollamaEmbedder(BASE, MODEL ?? '');

  it('calcola gli embedding con /api/embed', async () => {
    const [a, b] = await embedder.embed(['ciao', 'buongiorno'], 'passage');
    expect(a!.length).toBeGreaterThan(100);
    expect(a!.length).toBe(b!.length);
  });

  it('trova la risposta pertinente anche con parole diverse', async () => {
    const vecs = await embedder.embed(
      candidates.map((c) => `${c.context.excerpt}\n${c.text}`),
      'passage',
    );
    const index = new Map<string, EmbeddingRecord>(candidates.map((c, i) => [c.id, { id: c.id, modelId: embedder.id, dims: vecs[i]!.length, ...quantize(vecs[i]!) }]));
    // Solo la parte semantica: la risposta sui messaggi duplicati vince.
    const [q] = await embedder.embed([post.text], 'query');
    const sem = candidates.map((c) => [c.id, cosine(quantize(q!), index.get(c.id)!)] as const).sort((a, b) => b[1] - a[1]);
    console.log('semantica', sem.map(([id, s]) => `${id}=${s.toFixed(3)}`).join(' '));
    expect(sem[0]![0]).toBe('kafka');
    // Il punteggio ibrido usato da Tandem (70% semantico, 30% lessicale) è d'accordo.
    const scores = await hybridSimilarity(embedder, index, candidates, 15_000)(post, candidates);
    const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    console.log('ibrida', ranked.map(([id, s]) => `${id}=${s.toFixed(3)}`).join(' '));
    expect(ranked[0]![0]).toBe('kafka');
  });

  it('dice cosa manca quando il modello non c’è', async () => {
    await expect(ollamaEmbedder(BASE, 'modello-che-non-esiste').embed(['x'], 'query')).rejects.toThrow(/ollama pull modello-che-non-esiste/);
  });
});
