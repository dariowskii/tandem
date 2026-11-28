import type { Reaction } from '../schema';

/**
 * Etichette delle reazioni di LinkedIn (pulsanti del menu e stato del
 * pulsante «Consiglia»), nelle versioni attuali e in quelle precedenti.
 * In italiano oggi: Consiglia, Festeggia, Supporto, Cuore, Geniale, Divertente.
 * «like» va per ultimo: «Consiglia» compare anche in altri testi.
 */
const WORDS: [RegExp, Reaction][] = [
  [/festeggia|celebra|applaus|celebrate|félicit|felicitar|feiern/i, 'celebrate'],
  [/supporto|sostegno|support|soutien|apoyo|unterstütz/i, 'support'],
  [/cuore|amore|adoro|love|j[’']adore|me encanta|gefällt mir sehr/i, 'love'],
  [/geniale|interessante|insightful|instructif|interesante|aufschlussreich/i, 'insightful'],
  [/divertente|funny|drôle|divertido|lustig/i, 'funny'],
  [/consiglia|mi piace|like|j[’']aime|recomendar|me gusta|gefällt mir/i, 'like'],
];

/** Tipo di reazione da un'etichetta di LinkedIn, o null se non è una reazione. */
export function reactionFromLabel(label: string): Reaction | null {
  for (const [re, r] of WORDS) if (re.test(label)) return r;
  return null;
}
