import type { Profile } from '../profiles';
import { classifyAuthor } from '../relationships';
import { fullText, type RawPost } from '../types';
import { Bm25, jaccard } from './lexical';
import { contextBonus, interactionWeight } from './score';
import type { Interaction } from './types';

/** Testo indicizzato di un'interazione: il contesto del post a cui l'utente ha risposto. */
export function contextText(i: Interaction): string {
  const c = i.context;
  return [c.author, c.headline, c.topics.join(' '), c.reshareOf, c.excerpt].filter(Boolean).join(' · ');
}

/** Testo di ricerca per un post nuovo. */
export function queryText(post: RawPost): string {
  return [post.authorName, post.authorHeadline, post.reshare?.authorName, post.reshare?.authorHeadline, fullText(post)].filter(Boolean).join(' · ');
}

/** Similarità tra post nuovo e interazioni salvate: lessicale di default, vettoriale se disponibile. */
export type SimilarityFn = (post: RawPost, candidates: Interaction[]) => Promise<Map<string, number>> | Map<string, number>;

export function lexicalSimilarity(candidates: Interaction[]): SimilarityFn {
  const index = new Bm25(candidates, contextText);
  return (post) => new Map(index.search(queryText(post), 40).map((r) => [r.item.id, r.sim]));
}

/**
 * MMR: sceglie esempi pertinenti ma diversi tra loro.
 * λ alto = più pertinenza, basso = più varietà.
 */
export function mmr(scored: { interaction: Interaction; score: number }[], k: number, lambda = 0.7): Interaction[] {
  const pool = [...scored].sort((a, b) => b.score - a.score);
  const picked: Interaction[] = [];
  const maxScore = pool[0]?.score || 1;
  while (picked.length < k && pool.length) {
    let bestIdx = 0;
    let best = -Infinity;
    pool.forEach((c, idx) => {
      const redundancy = picked.length ? Math.max(...picked.map((p) => jaccard(p.text ?? '', c.interaction.text ?? ''))) : 0;
      const value = lambda * (c.score / maxScore) - (1 - lambda) * redundancy;
      if (value > best) {
        best = value;
        bestIdx = idx;
      }
    });
    picked.push(pool.splice(bestIdx, 1)[0]!.interaction);
  }
  return picked;
}

/**
 * Esempi per ogni post del batch: similarità × peso dell'interazione × bonus
 * di contesto, poi MMR. Le risposte valutate "no" non vengono mai proposte.
 */
export async function retrieveExamples(
  posts: RawPost[],
  profile: Profile,
  interactions: Interaction[],
  opts: {
    k: number;
    similarity?: SimilarityFn;
    now?: number;
    /** Per la timeline: esempi scelti per ogni post, col punteggio. */
    report?: (post: RawPost, picked: { interaction: Interaction; score: number }[]) => void;
  },
): Promise<Map<string, Interaction[]>> {
  const now = opts.now ?? Date.now();
  const candidates = interactions.filter((i) => i.text && (i.type === 'comment' || i.type === 'repost' || i.type === 'rating') && interactionWeight(i, now) > 0);
  // Stessa selezione di exampleCandidates (rag.ts), duplicata per non importare la RAG qui.
  const out = new Map<string, Interaction[]>();
  if (!candidates.length || opts.k <= 0) return out;
  const similarity = opts.similarity ?? lexicalSimilarity(candidates);
  for (const post of posts) {
    const sims = await similarity(post, candidates);
    const relation = classifyAuthor(post, profile.relations)?.kind;
    const scored = candidates
      .map((i) => ({ interaction: i, score: (sims.get(i.id) ?? 0) * interactionWeight(i, now) * contextBonus(i, { relation }) }))
      .filter((s) => s.score > 0);
    const picked = mmr(scored, opts.k);
    if (opts.report) {
      const byId = new Map(scored.map((s) => [s.interaction.id, s.score]));
      opts.report(post, picked.map((i) => ({ interaction: i, score: byId.get(i.id) ?? 0 })));
    }
    if (picked.length) out.set(post.urn, picked);
  }
  return out;
}
