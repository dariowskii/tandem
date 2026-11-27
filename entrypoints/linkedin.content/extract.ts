import { permalink, searchLink, tokenFromComponentKey } from '@/lib/linkedin/urn-map';
import type { PostImage, RawPost } from '@/lib/types';
import { CTA_RE, DEFAULT_SELECTORS, DEGREE_RE, FOLLOWERS_RE, PROMOTED_RE, TIME_RE, type Selectors } from './selectors';

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

export function cardToken(card: Element): string | null {
  return tokenFromComponentKey(card.getAttribute('componentkey') ?? '');
}

/** ID di ripiego quando il componentkey cambia formato: hash di autore e testo. */
function contentHash(author: string, text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0;
  for (const c of `${author}\u0000${text.slice(0, 300)}`) {
    const code = c.codePointAt(0)!;
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = (Math.imul(h2, 31) + code) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

/** URN letto direttamente dal DOM, quando la card mostra un commento in anteprima. */
function urnFromDom(card: Element, sel: Selectors): string | null {
  const key = card.querySelector(sel.commentKey)?.getAttribute('componentkey') ?? '';
  const m = /urn:li:comment:\((activity|ugcPost):(\d+),/.exec(key);
  return m ? `urn:li:${m[1]}:${m[2]}` : null;
}

function postTextEls(card: Element, sel: Selectors): Element[] {
  return safeQueryAll(card, sel.text).filter((el) => !el.closest(sel.commentScope));
}

/** Link autore "veri" (con il nome in un <p>), esclusi commenti e riga di contesto. */
function authorLinks(card: Element, sel: Selectors): Element[] {
  return [...card.querySelectorAll(sel.profileLink)].filter((a) => !a.closest(sel.commentScope) && a.querySelector('p'));
}

/** Nome, headline e orario da un blocco autore. */
function readAuthor(card: Element, link: Element, textEl: Element | null) {
  const container = headerContainer(card, link, textEl);
  const paras = [...container.querySelectorAll('p')]
    .filter((p) => link.contains(p) || precedes(link, p))
    .filter((p) => !textEl || precedes(p, textEl))
    .map((p) => clean(p.textContent))
    .filter(Boolean);
  const authorName = clean((link.querySelector('p') ?? link).textContent);
  const rest = paras.filter((p) => p !== authorName && !DEGREE_RE.test(p));
  const href = link.getAttribute('href') ?? undefined;
  return {
    authorName,
    authorHeadline: rest.find((p) => !TIME_RE.test(p) && !PROMOTED_RE.test(p) && !FOLLOWERS_RE.test(p) && !CTA_RE.test(p)),
    postedAgo: rest.find((p) => TIME_RE.test(p))?.replace(/\s*•\s*$/, ''),
    authorUrl: href ? new URL(href, 'https://www.linkedin.com').href.split('?')[0] : undefined,
  };
}

/** Un selettore salvato non valido non deve rompere il content script. */
export function safeQueryAll(root: ParentNode, selector: string): Element[] {
  if (!selector) return [];
  try {
    return [...root.querySelectorAll(selector)];
  } catch {
    return [];
  }
}

function precedes(a: Node, b: Node): boolean {
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/**
 * L'autore è il primo link profilo prima del testo che contiene un <p> (il
 * nome). I link della riga di contesto ("X ha commentato") contengono solo
 * <strong>, quelli dell'avatar solo svg/img.
 */
function authorBlock(card: Element, textEl: Element, sel: Selectors): { link: Element; container: Element } | null {
  if (sel.author) {
    // Override dal picker: l'elemento indicato dall'utente contiene il nome.
    const el = safeQueryAll(card, sel.author).find((e) => !e.closest(sel.commentScope));
    if (el) return { link: el.closest('a') ?? el, container: headerContainer(card, el.closest('a') ?? el, textEl) };
  }
  for (const a of card.querySelectorAll<HTMLAnchorElement>(sel.profileLink)) {
    if (!precedes(a, textEl)) break;
    if (a.closest(sel.commentScope)) continue;
    if (a.querySelector('p')) return { link: a, container: headerContainer(card, a, textEl) };
  }
  return null;
}

/** Risale dal link autore finché non include nome, headline e orario, senza arrivare al testo. */
function headerContainer(card: Element, link: Element, textEl: Element | null): Element {
  let el: Element = link;
  for (let i = 0; i < 5; i++) {
    const parent = el.parentElement;
    if (!parent || parent === card || (textEl && parent.contains(textEl))) break;
    el = parent;
  }
  return el;
}

/**
 * Post ricondiviso: il secondo blocco autore (quello del post originale) viene
 * prima di un testo. Ordine nel DOM: autore di chi condivide, suo commento
 * (opzionale), autore originale, testo originale.
 */
function detectReshare(card: Element, sel: Selectors) {
  const authors = authorLinks(card, sel);
  if (authors.length < 2) return null;
  const [sharer, original] = [authors[0]!, authors[1]!];
  const texts = postTextEls(card, sel);
  const originalText = texts.find((t) => precedes(original, t));
  if (!originalText) return null;
  const sharerText = texts.find((t) => precedes(sharer, t) && precedes(t, original)) ?? null;
  return { sharer, sharerText, original, originalText };
}

/** Immagini di contenuto sul CDN di LinkedIn (foto, slide, copertine di articoli e video). */
const CONTENT_IMAGE_RE = /media\.licdn\.com\/dms\/image\/.*\/(feedshare|articleshare|videocover|image-shrink|document)/i;
/** Avatar, loghi e sfondi: non sono il contenuto del post. */
const DECOR_IMAGE_RE = /(profile-displayphoto|profile-framedphoto|company-logo|profile-displaybackground|ghost|emoji)/i;
/** Testi alternativi generici che LinkedIn mette quando l'autore non ne ha scritto uno (IT/EN). */
const EMPTY_ALT_RE = /^(nessuna descrizione|nessun testo alternativo|no alternative text|no description|image|immagine|photo|foto)\b/i;
const MAX_IMAGES = 4;

export function extractImages(card: Element, sel: Selectors): PostImage[] {
  const out: PostImage[] = [];
  const seen = new Set<string>();
  for (const img of card.querySelectorAll('img')) {
    if (img.closest(sel.commentScope)) continue;
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!CONTENT_IMAGE_RE.test(src) || DECOR_IMAGE_RE.test(src)) continue;
    // Le miniature piccole (es. anteprime di link molto ridotte) non aggiungono informazioni.
    if (img.naturalWidth && img.naturalWidth < 120) continue;
    const key = src.split('?')[0]!;
    if (seen.has(key)) continue;
    seen.add(key);
    const alt = clean(img.getAttribute('alt'));
    out.push({ src, alt: alt && !EMPTY_ALT_RE.test(alt) ? alt.slice(0, 500) : undefined });
    if (out.length >= MAX_IMAGES) break;
  }
  return out;
}

/**
 * Estrae un post da una card del feed. `lookupUrn` risolve il token della card
 * con le coppie raccolte dai payload RSC. Ritorna null per card senza testo
 * o senza autore (es. moduli "Persone che potresti conoscere").
 */
export function extractPost(
  card: Element,
  lookupUrn: (token: string) => string | undefined,
  now = Date.now(),
  sel: Selectors = DEFAULT_SELECTORS,
): RawPost | null {
  const token = cardToken(card);

  const reshare = sel.author ? null : detectReshare(card, sel);
  const textEl = reshare ? reshare.sharerText : (postTextEls(card, sel)[0] ?? null);
  // Card senza testo (suggerimenti di profili, moduli…), a meno che non sia una ricondivisione.
  if (!textEl && !reshare) return null;
  const text = clean(textEl?.textContent);
  if (!text && !reshare) return null;
  const author = reshare
    ? { link: reshare.sharer, container: headerContainer(card, reshare.sharer, reshare.originalText) }
    : authorBlock(card, textEl!, sel);
  if (!author) return null;
  const who = readAuthor(card, author.link, reshare ? reshare.original : textEl);
  const { authorName, authorHeadline, postedAgo } = who;
  const anchorText = textEl ?? reshare!.originalText;

  const isPromoted = [...card.querySelectorAll('p, span')].some(
    (el) => !anchorText.contains(el) && !(reshare && reshare.originalText.contains(el)) && PROMOTED_RE.test(clean(el.textContent)),
  );

  // Riga di contesto: il primo <p> della card, se viene prima del blocco autore.
  const firstP = card.querySelector('p');
  const context =
    firstP && precedes(firstP, author.link) ? clean(firstP.textContent) : undefined;

  const urn = (token ? lookupUrn(token) : undefined) ?? urnFromDom(card, sel);
  const original = reshare ? { ...readAuthor(card, reshare.original, reshare.originalText), text: clean(reshare.originalText.textContent) } : null;
  const searchText = text || original?.text || authorName;

  return {
    urn: urn ?? (token ? `token:${token}` : `hash:${contentHash(authorName, searchText)}`),
    url: urn ? permalink(urn) : searchLink(searchText),
    hasRealUrn: !!urn,
    authorName,
    authorHeadline,
    authorUrl: who.authorUrl,
    text,
    postedAgo,
    isPromoted,
    context: context || undefined,
    reshare: original
      ? { authorName: original.authorName, authorHeadline: original.authorHeadline, authorUrl: original.authorUrl, text: original.text }
      : undefined,
    images: (() => {
      const images = extractImages(card, sel);
      return images.length ? images : undefined;
    })(),
    capturedAt: now,
  };
}
