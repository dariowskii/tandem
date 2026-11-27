import { extractPost, safeQueryAll } from '../extract';
import { DEFAULT_SELECTORS, resolveSelectors, cardQuery, type SelectorOverrides, type Selectors } from '../selectors';
import type { RawPost } from '@/lib/types';

/**
 * Ricava nuovi selettori a partire da una card indicata dall'utente. Funzioni
 * pure sul DOM (testabili con happy-dom): nessuna dipendenza dall'overlay.
 */

const MIN_TEXT = 40;
const RANDOM_RUN = /[A-Za-z0-9]{12,}/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Attributi che non identificano una struttura ma un contenuto. */
const SKIP_ATTRS = new Set(['class', 'style', 'href', 'src', 'srcset', 'alt', 'title', 'aria-label', 'id', 'tabindex', 'dir', 'lang', 'width', 'height', 'type', 'value', 'name', 'placeholder', 'aria-hidden']);

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** true se il valore contiene una parte generata (hash, uuid, id numerici lunghi). */
function looksRandom(value: string): boolean {
  if (UUID.test(value) || /\d{6,}/.test(value)) return true;
  const run = RANDOM_RUN.exec(value)?.[0];
  return !!run && /[A-Z]/.test(run) && /[a-z]/.test(run) && /\d/.test(run);
}

/** Parte stabile iniziale di un valore con suffisso generato: "update-card-focusXyz…" → "update-card-". */
function stablePrefix(value: string): string | null {
  const m = UUID.exec(value) ?? /\d{6,}/.exec(value) ?? RANDOM_RUN.exec(value);
  if (!m) return null;
  let prefix = value.slice(0, m.index);
  // Taglia una parola parziale finale (es. "focus" attaccato all'hash).
  const cut = prefix.search(/[-_:][A-Za-z]*$/);
  if (cut > 0) prefix = prefix.slice(0, cut + 1);
  return prefix.length >= 4 ? prefix : null;
}

function isSemanticClass(c: string): boolean {
  return c.length >= 4 && /^[a-z][a-z0-9]*([-_][a-z0-9]+)+$/.test(c) && !looksRandom(c);
}

/** Selettori candidati per un singolo elemento, dal più specifico al più generico. */
export function candidateSelectors(el: Element): string[] {
  const tag = el.tagName.toLowerCase();
  const out: string[] = [];
  const attrs: string[] = [];
  for (const { name, value } of [...el.attributes]) {
    if (SKIP_ATTRS.has(name) || name.startsWith('on')) continue;
    if (!value) {
      attrs.push(`[${name}]`);
      continue;
    }
    if (value.length <= 60 && !looksRandom(value)) attrs.push(`[${name}="${CSS.escape(value)}"]`);
    else {
      const prefix = stablePrefix(value);
      if (prefix) attrs.push(`[${name}^="${CSS.escape(prefix)}"]`);
      attrs.push(`[${name}]`);
    }
  }
  // Prima gli attributi pensati per identificare (testid), poi data-*, poi il resto (role…).
  const weight = (a: string) => (a.startsWith('[data-testid') ? 0 : a.startsWith('[data-') ? 1 : 2);
  attrs.sort((a, b) => weight(a) - weight(b));
  const classes = [...el.classList].filter(isSemanticClass).map((c) => `.${CSS.escape(c)}`);
  out.push(...attrs, ...classes);
  // Coppie di attributi: più precise quando un singolo attributo è troppo generico.
  for (let i = 0; i < attrs.length; i++) for (let j = i + 1; j < attrs.length; j++) out.push(attrs[i]! + attrs[j]!);
  out.push(...attrs.map((a) => tag + a), ...classes.map((c) => tag + c));
  return [...new Set(out)];
}

/** Profilo "da post": testo lungo e almeno un link a un profilo/pagina. */
export function looksLikePost(el: Element, sel: Selectors = DEFAULT_SELECTORS): boolean {
  return text(el).length >= MIN_TEXT && !!el.querySelector(sel.profileLink);
}

// Cache breve: durante il picker il mousemove chiede spesso gli stessi elementi, ma il feed cambia mentre scorri.
let postLikeCache = new WeakMap<Element, boolean>();
let cacheAt = 0;
function postLike(el: Element): boolean {
  if (Date.now() - cacheAt > 1500) {
    postLikeCache = new WeakMap();
    cacheAt = Date.now();
  }
  let v = postLikeCache.get(el);
  if (v === undefined) {
    v = looksLikePost(el);
    postLikeCache.set(el, v);
  }
  return v;
}

/** I figli sono impilati in colonna (stessa x e larghezza simile): è una lista di post, non colonne affiancate. */
function stackedVertically(els: Element[]): boolean {
  const rects = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
  if (rects.length < 2) return true; // senza layout (test) non si può verificare
  const x = rects[0]!.left;
  const w = rects[0]!.width;
  return rects.every((r) => Math.abs(r.left - x) < 24 && Math.abs(r.width - w) < Math.max(40, w * 0.15));
}

/**
 * Dal wrapper esterno scende lungo la catena di contenitori con un solo figlio
 * fino all'elemento più significativo (con role, data-testid o componentkey):
 * nel feed reale ogni card è avvolta da più div "vuoti".
 */
function refineCard(el: Element): Element {
  // Punteggio di "significatività": role e testid battono un componentkey, che vale solo se ha un prefisso stabile.
  const score = (e: Element) => {
    if (e.hasAttribute('role')) return 3;
    if (e.hasAttribute('data-testid')) return 2;
    const ck = e.getAttribute('componentkey');
    if (ck && (!looksRandom(ck) || stablePrefix(ck))) return 1;
    return 0;
  };
  let best = el;
  let bestScore = score(el);
  let cur = el;
  for (;;) {
    const kids = [...cur.children].filter((c) => text(c).length > 0);
    if (kids.length !== 1 || text(kids[0]!).length < text(cur).length * 0.95) break;
    cur = kids[0]!;
    // A parità vince il più esterno: i div interni con token casuali non devono rubare la card.
    const sc = score(cur);
    if (sc > bestScore) {
      best = cur;
      bestScore = sc;
    }
  }
  return bestScore > 0 ? best : el;
}

/**
 * Risale da un elemento qualsiasi alla card che lo contiene (usato anche per
 * l'effetto "magnetico"). Cerca il contenitore più alto i cui figli sono
 * almeno 3 post impilati in colonna (la lista del feed): la card è il figlio di
 * quel contenitore sul percorso, poi raffinato scendendo nei wrapper.
 */
export function snapToCard(start: Element, root: Element = document.body): Element | null {
  const path: Element[] = [];
  for (let el: Element | null = start; el && el !== root && el !== document.documentElement; el = el.parentElement) path.push(el);

  let card: Element | null = null;
  for (let i = 1; i < path.length; i++) {
    const parent = path[i]!;
    const kids = [...parent.children].filter(postLike);
    if (kids.length >= 3 && new Set(kids.map((k) => k.tagName)).size === 1 && stackedVertically(kids) && postLike(path[i - 1]!)) {
      card = path[i - 1]!; // il più alto vince: si continua a salire
    }
  }
  if (card) return refineCard(card);

  // Ripiego: primo antenato "da post" con almeno un fratello simile.
  let fallback: Element | null = null;
  for (const el of path) {
    const parent = el.parentElement;
    if (!parent || !postLike(el)) continue;
    if ([...parent.children].some((c) => c !== el && c.tagName === el.tagName && postLike(c))) return el;
    fallback ??= el;
  }
  return fallback;
}

/** Il blocco di testo principale della card: l'elemento più profondo che contiene quasi tutto il testo più lungo. */
export function guessTextElement(card: Element, sel: Selectors = DEFAULT_SELECTORS): Element | null {
  let best: Element | null = null;
  let bestLen = 0;
  for (const el of card.querySelectorAll('*')) {
    if (el.closest('a') || el.closest(sel.commentScope)) continue;
    if (el.querySelector(sel.profileLink)) continue;
    const len = text(el).length;
    if (len > bestLen) {
      best = el;
      bestLen = len;
    }
  }
  if (!best || bestLen < MIN_TEXT) return null;
  // Scende finché un figlio contiene ancora quasi tutto il testo.
  let el = best;
  for (;;) {
    const child = [...el.children].find((c) => text(c).length >= bestLen * 0.9);
    if (!child) return el;
    el = child;
  }
}

/** true se il link sta dentro una frase ("Anna ha commentato"): è la riga di contesto, non l'autore. */
function inSentence(a: Element): boolean {
  let el: Element = a;
  // Risale i wrapper che contengono solo il link.
  while (el.parentElement && text(el.parentElement) === text(a)) el = el.parentElement;
  return [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 1);
}

/** Link all'autore: primo link a un profilo con testo, prima del testo del post e non dentro una frase. */
export function guessAuthorElement(card: Element, textEl: Element | null, sel: Selectors = DEFAULT_SELECTORS): Element | null {
  const before = [...card.querySelectorAll(sel.profileLink)].filter(
    (a) => text(a).length >= 2 && !a.closest(sel.commentScope) && (!textEl || !!(a.compareDocumentPosition(textEl) & Node.DOCUMENT_POSITION_FOLLOWING)),
  );
  return before.find((a) => a.querySelector('p, h1, h2, h3, h4') && !inSentence(a)) ?? before.find((a) => !inSentence(a)) ?? before[0] ?? null;
}

/** Selettore di una card: deve includere la card scelta e il maggior numero di card "simili", poco altro. */
function bestCardSelector(card: Element, doc: Document | Element): { selector: string; matches: Element[] } | null {
  let best: { selector: string; matches: Element[]; score: number } | null = null;
  for (const selector of candidateSelectors(card)) {
    const all = safeQueryAll(doc, selector);
    if (!all.includes(card)) continue;
    const good = all.filter((el) => looksLikePost(el));
    // Escludi selettori che catturano elementi annidati tra loro (es. wrapper e card).
    if (all.some((a) => all.some((b) => a !== b && a.contains(b)))) continue;
    const precision = good.length / all.length;
    // Un attributo solo "presente" ([data-x]) è più fragile di uno con valore o prefisso.
    const bare = /^[a-z]*\[[\w-]+\]$/.test(selector) ? 0.5 : 0;
    const score = precision * 10 + Math.min(good.length, 20) * 0.3 - selector.length * 0.002 - bare;
    if (good.length >= 2 && (!best || score > best.score)) best = { selector, matches: good, score };
  }
  return best;
}

/** Selettore unico per il contenitore comune delle card (opzionale). */
function feedSelector(cards: Element[], doc: Document | Element): string {
  let el = cards[0]?.parentElement ?? null;
  while (el && el !== document.body) {
    if (cards.every((c) => el!.contains(c))) {
      for (const s of candidateSelectors(el)) {
        if (safeQueryAll(doc, s).length === 1) return s;
      }
      if (el.id && !looksRandom(el.id)) return `#${CSS.escape(el.id)}`;
    }
    el = el.parentElement;
  }
  return '';
}

/** Selettore relativo alla card che ritrova `target` (testo o autore) nel maggior numero di card. */
function bestInnerSelector(target: Element, cards: Element[]): string | null {
  let best: { selector: string; coverage: number } | null = null;
  const ownCard = cards.find((c) => c.contains(target));
  for (const selector of candidateSelectors(target)) {
    if (ownCard && safeQueryAll(ownCard, selector)[0] !== target) continue;
    const coverage = cards.filter((c) => text(safeQueryAll(c, selector)[0]).length > 0).length / cards.length;
    if (!best || coverage > best.coverage || (coverage === best.coverage && selector.length < best.selector.length)) {
      best = { selector, coverage };
    }
  }
  return best && best.coverage >= 0.5 ? best.selector : null;
}

export interface InferenceResult {
  overrides: SelectorOverrides;
  selectors: Selectors;
  cards: Element[];
  /** Post estratti con i nuovi selettori sulla pagina corrente. */
  posts: RawPost[];
}

/**
 * Calcola i selettori dalla card scelta. `picked` permette all'utente di
 * correggere testo e autore se l'euristica sbaglia.
 */
export function inferSelectors(
  card: Element,
  picked: { text?: Element | null; author?: Element | null } = {},
  doc: Document | Element = document,
): InferenceResult | null {
  const cardSel = bestCardSelector(card, doc);
  if (!cardSel) return null;
  const cards = cardSel.matches;

  const textEl = picked.text ?? guessTextElement(card);
  if (!textEl) return null;
  const textSelector = bestInnerSelector(textEl, cards);
  if (!textSelector) return null;

  // Autore: lasciamo l'euristica dei link profilo se funziona, altrimenti un selettore esplicito.
  let authorSelector = '';
  if (picked.author) authorSelector = bestInnerSelector(picked.author, cards) ?? '';

  const overrides: SelectorOverrides = {
    feed: feedSelector(cards, doc),
    card: cardSel.selector,
    text: textSelector,
    author: authorSelector,
    savedAt: Date.now(),
  };
  const selectors = resolveSelectors(overrides);
  const all = safeQueryAll(doc, cardQuery(selectors));
  const posts = all.flatMap((c) => extractPost(c, () => undefined, Date.now(), selectors) ?? []);
  return { overrides, selectors, cards: all, posts };
}
