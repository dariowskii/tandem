/**
 * Il feed SDUI di LinkedIn non espone l'URN dei post nel DOM: ogni card ha solo
 * un token opaco nel `componentkey`. Il collegamento token → URN si trova nei
 * payload RSC (script inline del primo caricamento e risposte di paginazione):
 *
 *   "semanticId":"commentsSectionAnchor-urn:li:activity:<ID>",
 *   "collectionId":"<…>-commentList<TOKEN>FeedType_…"
 *
 * Verificato sul feed reale a novembre 2026. Se LinkedIn cambia formato, questo
 * è l'unico punto da aggiornare.
 */
const PAIR_RE =
  /"semanticId":"commentsSectionAnchor-(urn:li:(?:activity|ugcPost|share):\d+)","collectionId":"[^"]*?commentList([A-Za-z0-9_-]{43})/g;

export const PAGINATION_URL_RE = /\/flagship-web\/rsc-action\/actions\/pagination/;

export type UrnPair = [token: string, urn: string];

export function extractUrnPairs(payload: string): UrnPair[] {
  const out: UrnPair[] = [];
  for (const m of payload.matchAll(PAIR_RE)) out.push([m[2]!, m[1]!]);
  return out;
}

/** `update-card-focus<TOKEN>FeedType_MAIN_FEED_RELEVANCE` → `<TOKEN>` */
export function tokenFromComponentKey(key: string): string | null {
  const m = /^update-card-focus([A-Za-z0-9_-]{43})/.exec(key);
  return m ? m[1]! : null;
}

export function permalink(urn: string): string {
  return `https://www.linkedin.com/feed/update/${urn}/`;
}

/** Link di ripiego quando l'URN non è noto: ricerca sulle prime parole del post. */
export function searchLink(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 12).join(' ');
  return `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(`"${words}"`)}`;
}

/** Bus di eventi tra lo script MAIN-world e il content script isolato. */
export const URN_EVENT = 'interactor:urn-pairs';
