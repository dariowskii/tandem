import type { PostRecord } from '../db';
import { normalize } from '../text';
import type { Interaction } from './types';

/** Chiave per riconoscere una risposta già valutata. */
export const ratingKey = (urn: string, text: string) => `${urn}|${normalize(text)}`;

/** Una risposta da valutare nell'allenamento a swipe. */
export interface TrainingItem {
  key: string;
  urn: string;
  rec: PostRecord;
  text: string;
  style: string | null;
  action: 'comment' | 'repost';
  /** true se è la proposta principale dell'analisi, false se è una variante. */
  primary: boolean;
}

/**
 * Coda di allenamento: prima le proposte principali non ancora valutate
 * (per rilevanza), poi le varianti generate su richiesta.
 */
export function buildTrainingQueue(records: PostRecord[], rated: ReadonlySet<string>): TrainingItem[] {
  const primary: TrainingItem[] = [];
  const variants: TrainingItem[] = [];
  const sorted = records
    .filter((r) => r.state === 'analyzed' && r.suggestion && (r.suggestion.action === 'comment' || r.suggestion.action === 'repost'))
    .sort((a, b) => b.suggestion!.relevance - a.suggestion!.relevance);
  for (const rec of sorted) {
    const s = rec.suggestion!;
    const action = s.action as 'comment' | 'repost';
    const main = action === 'comment' ? s.commentDraft : s.repostText;
    const push = (list: TrainingItem[], text: string | null | undefined, style: string | null, isPrimary: boolean) => {
      if (!text?.trim()) return;
      const key = ratingKey(rec.urn, text);
      if (rated.has(key) || list.some((i) => i.key === key) || primary.some((i) => i.key === key)) return;
      list.push({ key, urn: rec.urn, rec, text, style, action, primary: isPrimary });
    };
    push(primary, main, s.style ?? null, true);
    for (const v of rec.variants ?? []) push(variants, v.text, v.style, false);
  }
  return [...primary, ...variants];
}

/**
 * Coppia per il confronto A/B: due risposte ancora da valutare per lo stesso
 * post (la proposta principale contro una variante, se c'è). Null se non ce ne sono.
 */
export function findPair(queue: TrainingItem[]): [TrainingItem, TrainingItem] | null {
  const byUrn = new Map<string, TrainingItem[]>();
  for (const item of queue) byUrn.set(item.urn, [...(byUrn.get(item.urn) ?? []), item]);
  for (const items of byUrn.values()) {
    if (items.length < 2) continue;
    const a = items.find((i) => i.primary) ?? items[0]!;
    const b = items.find((i) => i !== a && i.style !== a.style) ?? items.find((i) => i !== a)!;
    return [a, b];
  }
  return null;
}

/** Chiavi delle risposte già valutate. */
export function ratedKeys(ratings: Interaction[]): Set<string> {
  return new Set(ratings.filter((i) => i.type === 'rating').map((i) => ratingKey(i.urn, i.text ?? '')));
}

const dayOf = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Valutazioni di oggi e giorni consecutivi con almeno una valutazione (oggi o ieri compresi). */
export function trainingStreak(ratings: Pick<Interaction, 'type' | 'at' | 'updatedAt'>[], now = Date.now()): { today: number; streak: number } {
  const days = new Set(ratings.filter((i) => i.type === 'rating').map((i) => dayOf(i.updatedAt ?? i.at)));
  const today = dayOf(now);
  const todayCount = ratings.filter((i) => i.type === 'rating' && dayOf(i.updatedAt ?? i.at) === today).length;
  let cursor = days.has(today) ? today : today - 86_400_000;
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    // Le date passano per il costruttore: niente errori con l'ora legale.
    const d = new Date(cursor);
    cursor = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
  }
  return { today: todayCount, streak };
}
