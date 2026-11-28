import type { ProfileSnapshot } from './db';
import { localSummary, profileStats, type ProfileStats, type ToneAxes } from './memory/profile';
import type { Interaction } from './memory/types';
import type { Profile } from './profiles';
import type { Reaction } from './schema';

const DAY = 86_400_000;

/** Colori ufficiali delle icone di reazione di LinkedIn. */
export const REACTION_COLORS: Record<Reaction, string> = {
  like: '#378fe9',
  celebrate: '#44712e',
  support: '#715e86',
  love: '#df704d',
  insightful: '#c37d16',
  funny: '#1a707e',
};
/** Giorni mostrati nel grafico dell'attività. */
export const ACTIVITY_DAYS = 14;

/** Consiglio rapido: chiave i18n (content.insights.tip.<key>) e parametri. */
export interface Tip {
  key: 'start' | 'quiet' | 'rising' | 'questions' | 'leads' | 'persona' | 'rule' | 'long' | 'steady';
  params: Record<string, string | number>;
}

/** Riepilogo per la sezione nella pagina del proprio profilo LinkedIn: solo dati, niente chiamate AI. */
export interface ProfileInsights {
  profileName: string;
  total: number;
  comments: number;
  reposts: number;
  reactions: number;
  acceptance: number | null;
  questionRate: number | null;
  /** Interazioni per giorno, dal più vecchio a oggi. */
  activity: number[];
  reactionMix: { reaction: Reaction; count: number }[];
  topics: { label: string; trend: 'up' | 'down' | 'flat' }[];
  tone: ToneAxes | null;
  headline: string | null;
  summary: string;
  tip: Tip;
  snapshotAt: number | null;
}

const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Interazioni per giorno negli ultimi `days` giorni (oggi compreso), dal più vecchio. */
export function dailyActivity(list: Pick<Interaction, 'at' | 'type'>[], days = ACTIVITY_DAYS, now = Date.now()): number[] {
  const today = startOfDay(now);
  const out = new Array<number>(days).fill(0);
  for (const i of list) {
    if (i.type === 'rating') continue; // l'allenamento non è attività su LinkedIn
    const idx = days - 1 - Math.round((today - startOfDay(i.at)) / DAY);
    if (idx >= 0 && idx < days) out[idx]!++;
  }
  return out;
}

const countSince = (list: Interaction[], from: number, to: number, type: Interaction['type']) =>
  list.filter((i) => i.type === type && i.at >= from && i.at < to).length;

/**
 * Un solo consiglio, il più utile adesso, scelto in locale dai dati: ritmo
 * della settimana, temi in crescita, abitudini di scrittura, relazioni.
 */
export function pickTip(stats: ProfileStats, list: Interaction[], profile: Pick<Profile, 'persona'>, snapshot: ProfileSnapshot | undefined, now = Date.now()): Tip {
  if (stats.total < 3) return { key: 'start', params: {} };
  const week = countSince(list, now - 7 * DAY, now + 1, 'comment');
  const before = countSince(list, now - 14 * DAY, now - 7 * DAY, 'comment');
  if (before >= 3 && week < before) return { key: 'quiet', params: { now: week, before } };
  const rising = stats.topics.find((x) => x.trend === 'up');
  if (rising) return { key: 'rising', params: { topic: rising.label } };
  if (stats.comments >= 5 && stats.questionRate != null && stats.questionRate < 0.2) {
    return { key: 'questions', params: { pct: Math.round(stats.questionRate * 100) } };
  }
  if (stats.comments >= 5 && stats.relations.lead === 0) return { key: 'leads', params: {} };
  if (!profile.persona.trim()) return { key: 'persona', params: {} };
  const rule = snapshot?.data.rules?.[0]?.trim();
  if (rule) return { key: 'rule', params: { rule } };
  if (stats.avgLength != null && stats.avgLength > 320) return { key: 'long', params: { chars: Math.round(stats.avgLength) } };
  return { key: 'steady', params: { count: dailyActivity(list, ACTIVITY_DAYS, now).reduce((a, b) => a + b, 0) } };
}

export function buildInsights(profile: Profile, list: Interaction[], snapshot: ProfileSnapshot | undefined, now = Date.now()): ProfileInsights {
  const stats = profileStats(list, now);
  return {
    profileName: profile.name,
    total: stats.total,
    comments: stats.comments,
    reposts: stats.reposts,
    reactions: stats.reactions,
    acceptance: stats.acceptance,
    questionRate: stats.questionRate,
    activity: dailyActivity(list, ACTIVITY_DAYS, now),
    reactionMix: stats.reactionMix,
    topics: stats.topics.slice(0, 5).map(({ label, trend }) => ({ label, trend })),
    tone: snapshot?.data.toneAxes ?? stats.tone,
    headline: snapshot?.data.headline?.trim() || null,
    summary: snapshot?.data.summary?.trim() || localSummary(stats),
    tip: pickTip(stats, list, profile, snapshot, now),
    snapshotAt: snapshot?.at ?? null,
  };
}
