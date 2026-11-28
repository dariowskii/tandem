import { trainingStreak } from './trainer-queue';
import type { Interaction } from './types';

/**
 * Gamification dell'allenamento: punti esperienza per ogni cosa che insegna
 * a Tandem come scrivi (valutazioni, stelle, risposte scritte o ritoccate,
 * esempi salvati, reazioni), livelli e badge. Tutto calcolato dai dati che
 * Tandem ha già: niente da salvare a parte, niente da falsare.
 */

/** Punti per tipo di insegnamento: vale di più ciò che dice di più su di te. */
export function xpOf(i: Pick<Interaction, 'type' | 'origin' | 'rating' | 'outcome'>): number {
  // Dire com'è andato un commento pubblicato è un insegnamento in più.
  return baseXp(i) + (i.outcome ? 2 : 0);
}

function baseXp(i: Pick<Interaction, 'type' | 'origin' | 'rating'>): number {
  switch (i.type) {
    case 'rating':
      // «Correggila tu»: una proposta riscritta vale quanto una risposta scritta.
      if (i.origin === 'handwritten' || i.origin === 'ai_edited') return 4;
      return i.rating?.stars ? 3 : 2;
    case 'reaction':
      return 1;
    case 'comment':
    case 'repost':
      return i.origin === 'curated' ? 5 : i.origin === 'handwritten' ? 4 : i.origin === 'ai_edited' ? 3 : 1;
    default:
      return 0;
  }
}

/** Soglie dei livelli (XP totali per raggiungerli). */
export const LEVELS = [0, 25, 60, 120, 220, 360, 550, 800, 1150, 1600] as const;

export interface Level {
  /** 1-based. */
  level: number;
  xp: number;
  /** XP all'inizio del livello e al prossimo (null all'ultimo). */
  from: number;
  to: number | null;
  /** 0–1 dentro il livello. */
  progress: number;
}

export function levelFor(xp: number): Level {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]!) idx = i;
  const from = LEVELS[idx]!;
  const to = LEVELS[idx + 1] ?? null;
  return { level: idx + 1, xp, from, to, progress: to == null ? 1 : (xp - from) / (to - from) };
}

export type BadgeId =
  | 'firstSwipe'
  | 'dailyGoal'
  | 'streak3'
  | 'streak7'
  | 'streak30'
  | 'stars50'
  | 'critic'
  | 'stylist'
  | 'firstRule'
  | 'fiveRules'
  | 'ownVoice'
  | 'curator';

export interface Badge {
  id: BadgeId;
  earned: boolean;
  /** Valore attuale e obiettivo, per la barra di avanzamento. */
  value: number;
  goal: number;
}

export interface Progress {
  level: Level;
  badges: Badge[];
  /** Sintonia 0–100: quanto Tandem ti conosce (quantità e qualità degli insegnamenti, regole apprese). */
  attunement: number;
  today: number;
  streak: number;
  bestStreak: number;
}

const dayOf = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Serie più lunga di giorni consecutivi con almeno una valutazione. */
export function bestStreak(ratings: Pick<Interaction, 'type' | 'at' | 'updatedAt'>[]): number {
  const days = [...new Set(ratings.filter((i) => i.type === 'rating').map((i) => dayOf(i.updatedAt ?? i.at)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const expected = prev == null ? null : new Date(new Date(prev).getFullYear(), new Date(prev).getMonth(), new Date(prev).getDate() + 1).getTime();
    run = expected === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function progressFor(list: Interaction[], rules: number, dailyGoal: number, now = Date.now()): Progress {
  const xp = list.reduce((a, i) => a + xpOf(i), 0);
  const ratings = list.filter((i) => i.type === 'rating');
  const { today, streak } = trainingStreak(ratings, now);
  const best = Math.max(streak, bestStreak(ratings));
  const perDay = new Map<number, number>();
  for (const r of ratings) perDay.set(dayOf(r.updatedAt ?? r.at), (perDay.get(dayOf(r.updatedAt ?? r.at)) ?? 0) + 1);
  const bestDay = Math.max(0, ...perDay.values());
  const stars = ratings.filter((r) => r.rating?.stars).length;
  const dislikes = ratings.filter((r) => r.rating && !r.rating.liked).length;
  const styles = new Set(ratings.map((r) => r.style).filter(Boolean)).size;
  const own = list.filter((i) => i.type !== 'reaction' && (i.origin === 'handwritten' || i.origin === 'ai_edited')).length;
  const curated = list.filter((i) => i.origin === 'curated').length;

  const b = (id: BadgeId, value: number, goal: number): Badge => ({ id, value: Math.min(value, goal), goal, earned: value >= goal });
  const badges = [
    b('firstSwipe', ratings.length, 1),
    b('dailyGoal', bestDay, dailyGoal),
    b('streak3', best, 3),
    b('streak7', best, 7),
    b('stars50', stars, 50),
    b('critic', dislikes, 20),
    b('stylist', styles, 5),
    b('firstRule', rules, 1),
    b('fiveRules', rules, 5),
    b('ownVoice', own, 10),
    b('curator', curated, 5),
    b('streak30', best, 30),
  ];

  // Sintonia: metà dalla quantità di insegnamenti (satura a 150 XP utili), il resto da
  // regole apprese, varietà di stili valutati e voce propria (risposte scritte o ritoccate).
  const attunement = Math.round(100 * (0.5 * Math.min(1, xp / 150) + 0.2 * Math.min(1, rules / 5) + 0.15 * Math.min(1, styles / 5) + 0.15 * Math.min(1, own / 10)));
  return { level: levelFor(xp), badges, attunement, today, streak, bestStreak: best };
}
