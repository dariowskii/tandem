/**
 * Traduzioni dell'interfaccia.
 *
 * I testi stanno in lib/i18n/locales/<lingua>/<area>.json. Per aggiungere una
 * lingua basta copiare la cartella `en`, tradurre i valori e compilare `meta.json`
 * (nome della lingua nella lingua stessa). Le chiavi sono "<area>.<percorso>":
 * es. `trainer.title` → locales/xx/trainer.json → { "title": "…" }.
 *
 * - Parametri: "Ciao {name}" con t('…', { name: 'Ada' }).
 * - Plurali: { "one": "{count} post", "other": "{count} post" } con t('…', { count: n }),
 *   secondo Intl.PluralRules della lingua (zero/one/two/few/many/other).
 * - Chiave mancante: si usa l'inglese, poi l'italiano, infine la chiave stessa.
 */

type Leaf = string | Partial<Record<Intl.LDMLPluralRule, string>>;
type Catalog = Map<string, Leaf>;

const PLURAL_KEYS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

const isPlural = (v: unknown): v is Record<string, string> =>
  !!v && typeof v === 'object' && Object.keys(v).length > 0 && Object.entries(v).every(([k, x]) => PLURAL_KEYS.has(k) && typeof x === 'string');

function flatten(prefix: string, value: unknown, out: Catalog): void {
  if (typeof value === 'string' || isPlural(value)) {
    out.set(prefix, value as Leaf);
    return;
  }
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flatten(prefix ? `${prefix}.${k}` : k, v, out);
}

const catalogs = new Map<string, Catalog>();
const names = new Map<string, string>();

/** Lingue disponibili, con il nome nella lingua stessa (si riempie con registerLocales). */
export const LANGUAGES: { code: string; name: string }[] = [];

/**
 * Registra i testi (moduli di locales/<lingua>/<area>.json). Ogni contesto carica
 * solo le aree che usa: il content script di LinkedIn non si porta dietro i testi
 * delle impostazioni. Vedi i18n/all.ts e i18n/content.ts.
 */
export function registerLocales(modules: Record<string, unknown>): void {
  for (const [path, data] of Object.entries(modules)) {
    const m = /locales\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!m) continue;
    const [, lang, area] = m as unknown as [string, string, string];
    if (area === 'meta') {
      names.set(lang, (data as { name?: string }).name ?? lang);
    } else {
      const catalog = catalogs.get(lang) ?? new Map();
      flatten(area, data, catalog);
      catalogs.set(lang, catalog);
    }
  }
  LANGUAGES.splice(0, LANGUAGES.length, ...[...catalogs.keys()].sort().map((code) => ({ code, name: names.get(code) ?? code })));
  // La lingua scelta prima della registrazione non poteva vedere le lingue disponibili: si ricalcola.
  const next = chosen && catalogs.has(chosen) ? chosen : detectLanguage();
  if (next !== current) {
    current = next;
    for (const l of listeners) l(current);
  }
}

export const FALLBACKS = ['en', 'it'];

/** Lingua dell'interfaccia del browser, se disponibile tra le nostre; altrimenti inglese. */
export function detectLanguage(): string {
  let ui = '';
  try {
    ui = (globalThis as { browser?: { i18n?: { getUILanguage?: () => string } } }).browser?.i18n?.getUILanguage?.() ?? '';
  } catch {
    /* fuori dall'estensione */
  }
  ui ||= typeof navigator !== 'undefined' ? navigator.language : '';
  const code = ui.toLowerCase().split(/[-_]/)[0] ?? '';
  return catalogs.has(code) ? code : 'en';
}

let current = detectLanguage();
/** Preferenza esplicita dell'utente (non "auto"), anche se arriva prima dei testi. */
let chosen: string | undefined;
const listeners = new Set<(lang: string) => void>();

/** "auto" segue il browser. */
export function setLanguage(pref: string | undefined): void {
  chosen = pref && pref !== 'auto' ? pref : undefined;
  const next = !pref || pref === 'auto' || !catalogs.has(pref) ? detectLanguage() : pref;
  if (next === current) return;
  current = next;
  for (const l of listeners) l(current);
}

export const getLanguage = () => current;

/** Locale per Intl / toLocaleString (oggi coincide con il codice della lingua). */
export const getLocale = () => current;

export function onLanguageChange(cb: (lang: string) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function lookup(key: string): Leaf | undefined {
  for (const lang of [current, ...FALLBACKS]) {
    const v = catalogs.get(lang)?.get(key);
    if (v !== undefined) return v;
  }
  return undefined;
}

export type Params = Record<string, string | number | null | undefined>;

export function t(key: string, params?: Params): string {
  const leaf = lookup(key);
  if (leaf === undefined) return key;
  let text: string;
  if (typeof leaf === 'string') text = leaf;
  else {
    const n = Number(params?.count ?? 0);
    const rule = n === 0 && leaf.zero !== undefined ? 'zero' : new Intl.PluralRules(current).select(n);
    text = leaf[rule] ?? leaf.other ?? Object.values(leaf)[0] ?? key;
  }
  return params ? text.replace(/\{(\w+)\}/g, (m, name: string) => (params[name] == null ? m : String(params[name]))) : text;
}

/** Vero se la chiave esiste (in qualunque lingua di ripiego). */
export const hasKey = (key: string) => lookup(key) !== undefined;

/** Per i test: tutte le chiavi di una lingua. */
export const keysOf = (lang: string) => [...(catalogs.get(lang)?.keys() ?? [])];
