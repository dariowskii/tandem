/**
 * Conoscenza del DOM di LinkedIn (feed SDUI, verificato a novembre 2026).
 * Questi sono i default: se LinkedIn cambia markup l'utente può ricalcolare
 * `feed`, `card`, `text` e `author` con il selettore visuale (picker), e gli
 * override salvati vengono uniti a questi valori in `resolveSelectors`.
 */
export interface Selectors {
  /** Contenitore della lista dei post. Vuoto = tutto il documento. */
  feed: string;
  /** Una card post, relativa a `feed`. */
  card: string;
  /** Testo del post, relativo alla card. */
  text: string;
  /** Link (o elemento) col nome dell'autore, relativo alla card. Vuoto = euristica. */
  author: string;
  /** Il testo di un commento in anteprima usa lo stesso testid: va escluso. */
  commentScope: string;
  profileLink: string;
  /** Il feed scorre dentro questo contenitore, non nella finestra. */
  scrollContainer: string;
  /** componentkey dei commenti, che contiene l'URN del post: ripiego utile. */
  commentKey: string;
}

export const DEFAULT_SELECTORS: Selectors = {
  feed: '[data-testid="mainFeed"]',
  card: '[role="listitem"][componentkey^="update-card-"]',
  text: '[data-testid="expandable-text-box"]',
  author: '',
  commentScope: '[componentkey^="replaceableComment"]',
  profileLink: 'a[href*="/in/"], a[href*="/company/"], a[href*="/showcase/"], a[href*="/school/"]',
  scrollContainer: 'main#workspace',
  commentKey: '[componentkey*="urn:li:comment:("]',
};

/** Selettori ricalcolati dall'utente col picker. */
export interface SelectorOverrides {
  feed: string;
  card: string;
  text: string;
  author: string;
  savedAt: number;
}

export function resolveSelectors(overrides: SelectorOverrides | null | undefined): Selectors {
  if (!overrides) return DEFAULT_SELECTORS;
  return { ...DEFAULT_SELECTORS, feed: overrides.feed, card: overrides.card, text: overrides.text, author: overrides.author };
}

/** Selettore completo delle card (feed + card). */
export function cardQuery(sel: Selectors): string {
  return sel.feed ? `${sel.feed} ${sel.card}` : sel.card;
}

/** Retro-compatibilità: i default come costante. */
export const SEL = DEFAULT_SELECTORS;

export const PROMOTED_RE = /^(post sponsorizzato|sponsorizzato|promosso|promoted|sponsored)$/i;
/** "9h •", "1g", "2 sett", "3 mesi", "5m", "1 anno" (it/en). */
export const TIME_RE = /^\d+\s?(min|m|h|g|d|w|sett|mes[ie]?|mo|a|anno|anni|y|yr)\b\.?\s*•?$/i;
export const DEGREE_RE = /^•\s?\d/;
export const FOLLOWERS_RE = /follower/i;
/** Call to action delle pagine aziendali, da non scambiare per headline. */
export const CTA_RE = /^(visita il sito|visit website|scopri di più|learn more|iscriviti|subscribe)\b/i;
