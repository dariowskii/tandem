import { words } from '../text';

export type Features = Record<string, number>;

const EMOJI = /\p{Extended_Pictographic}/u;
const FIRST_PERSON = new Set(['io', 'noi', 'ho', 'abbiamo', 'mi', 'ci', 'nostro', 'nostra', 'mio', 'mia', 'i', 'we', 'our', 'my', 'me', 'us']);

/**
 * Caratteristiche di stile di una risposta, calcolate localmente. Alimentano
 * il modello di preferenze: niente testo grezzo, solo segnali interpretabili.
 */
export function styleFeatures(text: string, meta: { style?: string | null; relation?: string; action?: string } = {}): Features {
  const f: Features = {};
  const len = text.trim().length;
  f[len < 120 ? 'len_short' : len <= 280 ? 'len_medium' : 'len_long'] = 1;
  if (text.includes('?')) f.question = 1;
  if (EMOJI.test(text)) f.emoji = 1;
  if (text.split(/[.!?]+\s/).filter((s) => s.trim()).length > 2) f.multi_sentence = 1;
  if (words(text).some((w) => FIRST_PERSON.has(w))) f.first_person = 1;
  if (/!/.test(text)) f.exclamation = 1;
  if (meta.style) f[`style_${meta.style}`] = 1;
  if (meta.action === 'repost') f.action_repost = 1;
  // Interazioni relazione × stile: "con i lead preferisce le domande".
  if (meta.relation && meta.relation !== 'other') {
    if (f.question) f[`${meta.relation}:question`] = 1;
    if (meta.style) f[`${meta.relation}:${meta.style}`] = 1;
  }
  return f;
}
