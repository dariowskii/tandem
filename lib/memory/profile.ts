import { getLocale, t } from '../i18n';
import type { Relationship } from '../relationships';
import { REACTIONS, type Reaction } from '../constants';
import { interactionWeight } from './score';
import type { Interaction } from './types';

/** Assi dell'impronta di stile (radar), 0–1. */
export const TONE_AXES = ['technical', 'curious', 'ironic', 'empathetic', 'concise'] as const;
export type ToneAxis = (typeof TONE_AXES)[number];
export type ToneAxes = Record<ToneAxis, number>;

export interface TopicStat {
  label: string;
  weight: number;
  /** Interazioni nelle ultime 4 settimane e nelle 4 precedenti. */
  recent: number;
  previous: number;
  trend: 'up' | 'down' | 'flat';
}

export interface AccuracyPoint {
  /** Inizio della settimana (lunedì, ore 0). */
  week: number;
  rate: number;
  n: number;
}

export interface ProfileStats {
  total: number;
  comments: number;
  reposts: number;
  reactions: number;
  ratings: number;
  reactionMix: { reaction: Reaction; count: number }[];
  relations: Record<Relationship, number>;
  topics: TopicStat[];
  /** Sentiment medio (-1…1) dei post con cui interagisci, se noto. */
  sentiment: number | null;
  avgLength: number | null;
  questionRate: number | null;
  /** Quota di proposte accettate (bozze usate intatte o valutate con il sì). */
  acceptance: number | null;
  accuracy: AccuracyPoint[];
  /** Stima locale dell'impronta di stile, usata finché non c'è la sintesi AI. */
  tone: ToneAxes | null;
  firstAt: number | null;
}

const DAY = 86_400_000;
const WEEK = 7 * DAY;

export function weekStart(t: number): number {
  const d = new Date(t);
  const monday = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - monday).getTime();
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** I testi che rappresentano l'utente: niente valutazioni negative. */
function voiceTexts(list: Interaction[]): Interaction[] {
  return list.filter((i) => i.text && (i.type === 'comment' || i.type === 'repost' || (i.type === 'rating' && i.rating?.liked)));
}

/** Statistiche del profilo, tutte calcolate in locale dalle interazioni. */
export function profileStats(list: Interaction[], now = Date.now()): ProfileStats {
  const count = (t: Interaction['type']) => list.filter((i) => i.type === t).length;
  const reactionCounts = new Map<Reaction, number>();
  for (const i of list) if (i.type === 'reaction' && i.reaction) reactionCounts.set(i.reaction, (reactionCounts.get(i.reaction) ?? 0) + 1);
  const reactionMix = REACTIONS.map((reaction) => ({ reaction, count: reactionCounts.get(reaction) ?? 0 })).filter((r) => r.count > 0);

  // Le valutazioni negative non dicono niente su chi segui o cosa ti interessa.
  const engaged = list.filter((i) => !(i.type === 'rating' && !i.rating?.liked));
  const relations: Record<Relationship, number> = { colleague: 0, competitor: 0, lead: 0, watch: 0, other: 0 };
  for (const i of engaged) relations[i.context.relation] = (relations[i.context.relation] ?? 0) + 1;

  const topicMap = new Map<string, TopicStat>();
  for (const i of engaged) {
    const w = i.type === 'reaction' ? 1 : interactionWeight(i, now);
    const age = now - i.at;
    for (const raw of i.context.topics ?? []) {
      const label = raw.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      const t = topicMap.get(key) ?? { label, weight: 0, recent: 0, previous: 0, trend: 'flat' as const };
      t.weight += w;
      if (age <= 28 * DAY) t.recent++;
      else if (age <= 56 * DAY) t.previous++;
      topicMap.set(key, t);
    }
  }
  const topics = [...topicMap.values()]
    .map((t) => ({
      ...t,
      trend: (t.recent >= 2 && t.recent > t.previous * 1.25 ? 'up' : t.previous >= 2 && t.recent < t.previous * 0.75 ? 'down' : 'flat') as TopicStat['trend'],
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 10);

  const sentiments = engaged.map((i) => i.context.sentiment).filter((s): s is number => typeof s === 'number');
  const sentiment = sentiments.length ? sentiments.reduce((a, b) => a + b, 0) / sentiments.length : null;

  const texts = voiceTexts(list);
  const avgLength = texts.length ? texts.reduce((a, i) => a + i.text!.length, 0) / texts.length : null;
  const questionRate = texts.length ? texts.filter((i) => i.text!.includes('?')).length / texts.length : null;

  // Accettazione: bozze AI usate intatte o valutate con il sì, sul totale delle bozze giudicate.
  // Le varianti hanno uno stile volutamente diverso: non dicono quanto è precisa la proposta.
  const judged = list.filter((i) => (i.type === 'rating' && !i.variant) || ((i.type === 'comment' || i.type === 'repost') && (i.origin === 'ai_used' || i.origin === 'ai_edited')));
  const accepted = (i: Interaction) => (i.type === 'rating' ? !!i.rating?.liked : i.origin === 'ai_used');
  const acceptance = judged.length ? judged.filter(accepted).length / judged.length : null;

  const firstWeek = weekStart(now) - 7 * WEEK;
  const accuracy: AccuracyPoint[] = [];
  for (let w = firstWeek; w <= now; w = weekStart(w + WEEK + DAY)) {
    const inWeek = judged.filter((i) => weekStart(i.at) === w);
    if (inWeek.length) accuracy.push({ week: w, rate: inWeek.filter(accepted).length / inWeek.length, n: inWeek.length });
  }

  const styled = texts.filter((i) => i.style);
  const share = (...styles: string[]) => (styled.length ? styled.filter((i) => styles.includes(i.style!)).length / styled.length : 0);
  const tone: ToneAxes | null =
    texts.length >= 3
      ? {
          technical: clamp01(share('insight') * 1.6),
          curious: clamp01((questionRate ?? 0) * 1.3),
          ironic: clamp01(share('humor') * 2.5),
          empathetic: clamp01(share('support', 'praise', 'story') * 1.6),
          concise: clamp01(1 - ((avgLength ?? 0) - 60) / 240),
        }
      : null;

  return {
    total: list.length,
    comments: count('comment'),
    reposts: count('repost'),
    reactions: count('reaction'),
    ratings: count('rating'),
    reactionMix,
    relations,
    topics,
    sentiment,
    avgLength,
    questionRate,
    acceptance,
    accuracy,
    tone,
    firstAt: list.length ? Math.min(...list.map((i) => i.at)) : null,
  };
}

/** Campione pesato per la sintesi AI: i testi più rappresentativi, più un riassunto delle reazioni. */
export function synthesisSample(list: Interaction[], max = 60, now = Date.now()): { texts: Interaction[]; reactions: string } {
  const texts = voiceTexts(list)
    .map((i) => ({ i, w: interactionWeight(i, now) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, max)
    .map((x) => x.i);
  const stats = profileStats(list, now);
  const reactions = stats.reactionMix.map((r) => `${r.reaction}: ${r.count}`).join(', ');
  return { texts, reactions };
}

const SUMMARY_RELATIONS: Exclude<Relationship, 'other'>[] = ['lead', 'colleague', 'competitor', 'watch'];

/** Sintesi in una frase, calcolata in locale, finché non c'è quella dell'AI. */
export function localSummary(s: ProfileStats): string {
  const parts: string[] = [];
  const topRel = SUMMARY_RELATIONS.filter((r) => s.relations[r] > 0).sort((a, b) => s.relations[b] - s.relations[a])[0];
  const topics = new Intl.ListFormat(getLocale(), { style: 'long', type: 'conjunction' }).format(s.topics.slice(0, 2).map((x) => x.label));
  const who = topRel ? t(`profile.summary.who.${topRel}`) : '';
  if (topRel && s.topics.length) parts.push(t('profile.summary.interactWithTopics', { who, topics }));
  else if (topRel) parts.push(t('profile.summary.interactWith', { who }));
  else if (s.topics.length) parts.push(t('profile.summary.interactTopics', { topics }));
  if (s.avgLength != null) {
    const len = s.avgLength < 110 ? 'short' : s.avgLength < 220 ? 'mid' : 'long';
    parts.push(t(`profile.summary.${len}${s.questionRate && s.questionRate >= 0.4 ? 'Q' : ''}`));
  }
  return parts.join(' ') || t('profile.summary.fallback');
}
