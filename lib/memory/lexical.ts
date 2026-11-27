import { words } from '../text';

/** Stopword IT/EN più comuni: non aiutano a capire di cosa parla un post. */
const STOP = new Set(
  words(
    'il lo la i gli le un uno una di a da in con su per tra fra e o ma se che chi non più come anche del della dei delle degli al alla ai alle dal dalla nel nella sul sulla è sono ho hai ha abbiamo hanno essere avere questo questa questi quello quella mi ti si ci vi ne sì no molto tutto tutti ogni cosa quando dove perché quindi però già ancora poi solo' +
    ' the a an of to in on for with and or but if is are was were be been it this that these those i you he she we they my your our their at by from as not no yes so do does did have has had will would can could just very all any more most'
  ),
);

export function tokens(text: string): string[] {
  return words(text).filter((w) => w.length > 1 && !STOP.has(w));
}

/** Indice BM25 in memoria: con poche migliaia di testi brevi si costruisce in pochi millisecondi. */
export class Bm25<T> {
  private docs: { item: T; tf: Map<string, number>; len: number }[] = [];
  private df = new Map<string, number>();
  private avgLen = 0;

  constructor(
    items: T[],
    textOf: (item: T) => string,
    private k1 = 1.2,
    private b = 0.75,
  ) {
    for (const item of items) {
      const toks = tokens(textOf(item));
      const tf = new Map<string, number>();
      for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.docs.push({ item, tf, len: toks.length });
    }
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  /** Risultati con similarità normalizzata 0–1 rispetto al migliore. */
  search(query: string, limit = 20): { item: T; sim: number }[] {
    const q = [...new Set(tokens(query))];
    if (!q.length || !this.docs.length) return [];
    const n = this.docs.length;
    const scored = this.docs.map((d) => {
      let score = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / (this.avgLen || 1)));
      }
      return { item: d.item, score };
    });
    const top = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
    const max = top[0]?.score ?? 1;
    return top.map((s) => ({ item: s.item, sim: s.score / max }));
  }
}

/** Similarità di Jaccard tra due testi (per evitare esempi quasi identici). */
export function jaccard(a: string, b: string): number {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}
