/** Utilità di testo condivise: normalizzazione, token, distanza di modifica. */

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Parole (lettere e numeri), minuscole e senza accenti. */
export function words(s: string): string[] {
  return normalize(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Distanza di Levenshtein tra due sequenze di parole (memoria O(min(n, m))). */
export function wordDistance(a: string[], b: string[]): number {
  if (a.length < b.length) [a, b] = [b, a];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Quanto il testo finale si discosta dalla bozza: 0 = identico, 1 = riscritto.
 * Senza bozza (scritto da zero) vale 1.
 */
export function editRatio(draft: string | null | undefined, final: string): number {
  if (!draft?.trim()) return 1;
  const a = words(draft);
  const b = words(final);
  if (!a.length && !b.length) return 0;
  return Math.min(1, wordDistance(a, b) / Math.max(a.length, b.length));
}
