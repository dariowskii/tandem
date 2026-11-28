import { storage } from 'wxt/utils/storage';
import { REACTIONS, type Reaction } from '../constants';

/**
 * Ordine delle voci nel menu reazioni di LinkedIn: è lo stesso in ogni lingua
 * (oggi in italiano: Consiglia, Festeggia, Supporto, Cuore, Geniale, Divertente).
 */
export const MENU_ORDER: readonly Reaction[] = REACTIONS;

/**
 * Etichette imparate dal menu reazioni nella lingua dell'utente (etichetta
 * normalizzata → reazione). Restano salvate finché il menu non ricompare:
 * se LinkedIn le cambia, si aggiornano da sole.
 */
export const reactionLabelsItem = storage.defineItem<Record<string, Reaction>>('local:reactionLabels', { fallback: {} });

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Etichette del menu (nell'ordine in cui compaiono) → mappa etichetta-reazione. Null se non è il menu. */
export function learnMenuLabels(labels: string[]): Record<string, Reaction> | null {
  if (labels.length !== MENU_ORDER.length) return null;
  const clean = labels.map(norm);
  if (clean.some((l) => !l || l.length > 30) || new Set(clean).size !== clean.length) return null;
  return Object.fromEntries(clean.map((l, i) => [l, MENU_ORDER[i]!]));
}

/**
 * Ripiego quando il menu non è ancora stato visto: etichette note, attuali e
 * precedenti, in alcune lingue. «like» va per ultimo.
 */
const WORDS: [RegExp, Reaction][] = [
  [/festeggia|celebra|applaus|celebrate|félicit|felicitar|feiern/i, 'celebrate'],
  [/supporto|sostegno|support|soutien|apoyo|unterstütz/i, 'support'],
  [/cuore|amore|adoro|love|j[’']adore|me encanta/i, 'love'],
  [/geniale|interessante|insightful|instructif|interesante|aufschlussreich/i, 'insightful'],
  [/divertente|funny|drôle|divertido|lustig/i, 'funny'],
  [/consiglia|mi piace|like|j[’']aime|recomendar|me gusta|gefällt mir/i, 'like'],
];

/**
 * Tipo di reazione da un'etichetta di LinkedIn (voce del menu o stato del
 * pulsante): prima le etichette imparate nella lingua dell'utente, poi il ripiego.
 */
export function reactionFromLabel(label: string, learned: Record<string, Reaction> = {}): Reaction | null {
  const l = norm(label);
  if (!l) return null;
  if (learned[l]) return learned[l]!;
  // Stato del pulsante ("Stato pulsante reazione: Geniale"): l'etichetta imparata alla fine del testo.
  for (const [known, r] of Object.entries(learned)) if (l.endsWith(` ${known}`) || l.endsWith(`: ${known}`)) return r;
  for (const [re, r] of WORDS) if (re.test(label)) return r;
  return null;
}
