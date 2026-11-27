/** Post letto dal DOM del feed. Nessun campo arriva da API interne di LinkedIn. */
export interface RawPost {
  /** ID stabile del post (URN LinkedIn o fallback hash). */
  urn: string;
  /** Link per riaprire il post. */
  url: string;
  /** true se `urn` è un URN reale, false se è un hash di fallback. */
  hasRealUrn: boolean;
  authorName: string;
  authorHeadline?: string;
  authorUrl?: string;
  text: string;
  postedAgo?: string;
  isPromoted: boolean;
  /** Riga di contesto sopra il post, es. "Mario Rossi ha consigliato questo". */
  context?: string;
  /**
   * Post ricondiviso: `authorName`/`text` sono di chi condivide (il suo
   * commento, anche vuoto), qui c'è il post originale.
   */
  reshare?: {
    authorName: string;
    authorHeadline?: string;
    authorUrl?: string;
    text: string;
  };
  /** Immagini del post (o del post ricondiviso): URL sul CDN di LinkedIn e testo alternativo, se utile. */
  images?: PostImage[];
  capturedAt: number;
}

export interface PostImage {
  src: string;
  alt?: string;
}

/** Testo completo da valutare: commento di chi condivide + post originale. */
export function fullText(post: Pick<RawPost, 'text' | 'reshare'>): string {
  return [post.text, post.reshare?.text].filter(Boolean).join('\n\n');
}
