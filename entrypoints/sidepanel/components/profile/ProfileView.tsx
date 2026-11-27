import { Ban, GalleryVerticalEnd, Loader2, RefreshCw, Sparkles, TrendingDown, TrendingUp, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { getSnapshot, type ProfileSnapshot } from '@/lib/db';
import { preferenceItem, rulesFrom } from '@/lib/memory/preference';
import { profileStats, type ProfileStats } from '@/lib/memory/profile';
import { listInteractions } from '@/lib/memory/store';
import type { Interaction } from '@/lib/memory/types';
import { RELATIONSHIP_LABELS, type Relationship } from '@/lib/relationships';
import type { Reaction } from '@/lib/schema';
import { dbVersionItem } from '@/lib/settings';
import { btn, btnPrimary, cx, useStorageItem } from '@/lib/ui';
import { REACTION_LABELS } from '../reactions';
import { Radar } from './Radar';

/** Colori ufficiali delle icone di reazione di LinkedIn. */
export const REACTION_COLORS: Record<Reaction, string> = {
  like: '#378fe9',
  celebrate: '#44712e',
  support: '#715e86',
  love: '#df704d',
  insightful: '#c37d16',
  funny: '#1a707e',
};

const RELATION_ORDER: Exclude<Relationship, 'other'>[] = ['lead', 'colleague', 'competitor', 'watch'];

type SynthState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string };

function ago(at: number, now = Date.now()): string {
  const days = Math.floor((now - at) / 86_400_000);
  if (days <= 0) return t('profile.ago.today');
  if (days === 1) return t('profile.ago.yesterday');
  return t('profile.ago.days', { count: days });
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Sintesi in una frase, calcolata in locale, finché non c'è quella dell'AI. */
function localSummary(s: ProfileStats): string {
  const parts: string[] = [];
  const topRel = RELATION_ORDER.filter((r) => s.relations[r] > 0).sort((a, b) => s.relations[b] - s.relations[a])[0];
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

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <span className="text-[20px] leading-tight font-semibold tabular-nums">{value}</span>
      <span className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">{label}</span>
    </div>
  );
}

function ReactionMix({ mix }: { mix: ProfileStats['reactionMix'] }) {
  const total = mix.reduce((a, r) => a + r.count, 0);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={mix.map((r) => `${REACTION_LABELS[r.reaction].label} ${pct(r.count / total)}`).join(', ')}>
        {mix.map((r, i) => (
          <span
            key={r.reaction}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ flexGrow: r.count, background: REACTION_COLORS[r.reaction], animation: `ix-rise 400ms cubic-bezier(.16,1,.3,1) ${i * 60}ms both` }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
        {mix
          .slice()
          .sort((a, b) => b.count - a.count)
          .map((r) => (
            <li key={r.reaction} className="flex min-w-0 items-center gap-1.5 text-xs">
              <span className="size-2 shrink-0 rounded-full" style={{ background: REACTION_COLORS[r.reaction] }} />
              <span className="truncate">
                {REACTION_LABELS[r.reaction].emoji} {REACTION_LABELS[r.reaction].label}
              </span>
              <span className="ml-auto text-neutral-500 tabular-nums">{pct(r.count / total)}</span>
            </li>
          ))}
      </ul>
    </div>
  );
}

function Sentiment({ value }: { value: number }) {
  const pos = ((value + 1) / 2) * 100;
  const verdict = t(value > 0.25 ? 'profile.sentiment.positive' : value < -0.25 ? 'profile.sentiment.negative' : 'profile.sentiment.neutral');
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800" role="meter" aria-valuemin={-1} aria-valuemax={1} aria-valuenow={Number(value.toFixed(2))} aria-label={t('profile.sentiment.aria')}>
        <span className="absolute top-0 left-1/2 h-full w-px bg-neutral-400" />
        <span
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-600 shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-[left] duration-700 ease-out dark:border-neutral-900 dark:bg-sky-300"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="flex justify-between text-[11px] text-neutral-500">
        <span>{t('profile.sentiment.critical')}</span>
        <span>{t('profile.sentiment.neutralLabel')}</span>
        <span>{t('profile.sentiment.positiveLabel')}</span>
      </div>
      <p className="text-xs text-neutral-600 dark:text-neutral-400">{verdict}</p>
    </div>
  );
}

function Accuracy({ points }: { points: ProfileStats['accuracy'] }) {
  const W = 280;
  const H = 56;
  const x = (i: number) => (points.length === 1 ? W / 2 : 6 + (i * (W - 12)) / (points.length - 1));
  const y = (r: number) => 6 + (1 - r) * (H - 12);
  const line = points.map((p, i) => `${x(i)},${y(p.rate)}`).join(' ');
  const first = points[0]!;
  const last = points.at(-1)!;
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2">
        <span className="text-[20px] leading-tight font-semibold tabular-nums">{pct(last.rate)}</span>
        <span className="text-xs text-neutral-600 dark:text-neutral-400">
          {points.length > 1 ? t('profile.accuracy.thisWeekWas', { rate: pct(first.rate), date: fmt(first.week) }) : t('profile.accuracy.thisWeek')}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" preserveAspectRatio="none" role="img" aria-label={points.map((p) => `${fmt(p.week)}: ${pct(p.rate)}`).join(', ')}>
        <line x1={0} x2={W} y1={y(0.5)} y2={y(0.5)} className="stroke-neutral-200 dark:stroke-neutral-800" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {points.length > 1 && (
          <polyline points={line} className="fill-none stroke-sky-600 dark:stroke-sky-300" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        )}
        {points.map((p, i) => (
          <circle key={p.week} cx={x(i)} cy={y(p.rate)} r={i === points.length - 1 ? 3.5 : 2} className="fill-sky-600 dark:fill-sky-300" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <p className="text-[11px] text-neutral-500">{t('profile.accuracy.note')}</p>
    </div>
  );
}

export function ProfileView({ profileId, autoSynthesis, onTrain }: { profileId: string; autoSynthesis: boolean; onTrain: () => void }) {
  const [dbVersion] = useStorageItem(dbVersionItem);
  const [models] = useStorageItem(preferenceItem);
  const [interactions, setInteractions] = useState<Interaction[] | null>(null);
  const [snapshot, setSnapshot] = useState<ProfileSnapshot | undefined>();
  const [synth, setSynth] = useState<SynthState>({ kind: 'idle' });
  const autoTried = useRef(false);

  useEffect(() => {
    void Promise.all([listInteractions(profileId), getSnapshot(profileId)]).then(([list, snap]) => {
      setInteractions(list);
      setSnapshot(snap);
    });
  }, [profileId, dbVersion]);

  const stats = useMemo(() => (interactions ? profileStats(interactions) : null), [interactions]);
  const learned = useMemo(() => rulesFrom(models?.[profileId] ?? { bias: 0, weights: {}, samples: 0, likes: 0, updatedAt: 0 }), [models, profileId]);

  const synthesize = async (force: boolean) => {
    if (force) setSynth({ kind: 'loading' });
    try {
      const res = (await browser.runtime.sendMessage({ type: 'profile:synthesize', force })) as { ok: boolean; error?: string } | undefined;
      if (res && !res.ok) setSynth({ kind: 'error', message: res.error ?? t('profile.synth.unknown') });
      else setSynth({ kind: 'idle' });
    } catch (err) {
      setSynth({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  // Con l'analisi automatica, la sintesi si aggiorna da sola (al massimo una volta al giorno).
  useEffect(() => {
    if (!autoSynthesis || autoTried.current || !interactions) return;
    autoTried.current = true;
    void synthesize(false);
  }, [autoSynthesis, interactions]);

  if (!stats) return null;

  if (stats.total < 3) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-lg bg-white px-6 py-8 text-center shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900">
        <span className="flex size-10 items-center justify-center rounded-full bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
          <UserRound size={20} />
        </span>
        <p className="mt-1 text-[14px] font-semibold">{t('profile.empty.title')}</p>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          {t('profile.empty.body')}
        </p>
        <button className={cx(btnPrimary, 'mt-3')} onClick={onTrain}>
          <GalleryVerticalEnd size={13} /> {t('profile.empty.cta')}
        </button>
      </div>
    );
  }

  const data = snapshot?.data;
  const axes = data?.toneAxes ?? stats.tone;
  const relations = RELATION_ORDER.filter((r) => stats.relations[r] > 0);
  const rules = [...learned.map((r) => r.label), ...(data?.rules ?? [])];
  const stale = snapshot ? stats.total - snapshot.basedOn : stats.total;

  return (
    <div className="flex flex-col gap-2.5">
      <section className="rounded-lg bg-white shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]">
        <div className="flex flex-col gap-1 px-3 pt-3">
          <h2 className="text-[16px] leading-snug font-semibold text-balance">{data?.headline ?? t('profile.headline')}</h2>
          <p className="text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-400">{data?.summary ?? localSummary(stats)}</p>
        </div>
        {axes && (
          <div className="px-3 pt-2">
            <Radar axes={axes} estimate={!data} />
          </div>
        )}
        <div className="flex items-stretch border-t border-neutral-200 py-2.5 dark:border-neutral-800">
          <Metric value={String(stats.comments + stats.reposts)} label={t('profile.metric.comments')} />
          <span className="w-px bg-neutral-200 dark:bg-neutral-800" />
          <Metric value={String(stats.reactions)} label={t('profile.metric.reactions')} />
          <span className="w-px bg-neutral-200 dark:bg-neutral-800" />
          <Metric value={stats.acceptance == null ? '–' : pct(stats.acceptance)} label={t('profile.metric.accepted')} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-neutral-200 px-3 py-2 dark:border-neutral-800">
          <span className="min-w-0 truncate text-[11px] text-neutral-500">
            {synth.kind === 'error'
              ? null
              : snapshot
                ? t('profile.synth.status', { ago: ago(snapshot.at), updates: stale > 0 ? t('profile.synth.updates', { count: stale }) : t('profile.synth.upToDate') })
                : t('profile.synth.local')}
          </span>
          <button className={cx(btn, 'shrink-0')} onClick={() => void synthesize(true)} disabled={synth.kind === 'loading'}>
            {synth.kind === 'loading' ? <Loader2 size={12} className="animate-spin" /> : snapshot ? <RefreshCw size={12} /> : <Sparkles size={12} />}
            {synth.kind === 'loading' ? t('profile.synth.loading') : snapshot ? t('profile.synth.refresh') : t('profile.synth.run')}
          </button>
        </div>
        {synth.kind === 'error' && (
          <p className="border-t border-neutral-200 px-3 py-2 text-[11px] text-red-600 dark:border-neutral-800 dark:text-red-400" role="alert">
            {t('profile.synth.error', { message: synth.message })}
          </p>
        )}
      </section>

      {rules.length > 0 || (data?.avoid.length ?? 0) > 0 ? (
        <Section title={t('profile.learned')}>
          <ul className="flex flex-col gap-1.5">
            {rules.slice(0, 6).map((r) => (
              <li key={r} className="flex items-start gap-2 text-[13px]">
                <Sparkles size={13} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-300" />
                <span>{r}</span>
              </li>
            ))}
            {data?.avoid.slice(0, 3).map((r) => (
              <li key={r} className="flex items-start gap-2 text-[13px] text-neutral-600 dark:text-neutral-400">
                <Ban size={13} className="mt-0.5 shrink-0" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {stats.topics.length > 0 && (
        <Section title={t('profile.topics.title')} aside={<span className="text-[11px] text-neutral-500">{t('profile.topics.window')}</span>}>
          <ul className="flex flex-wrap gap-1.5">
            {stats.topics.map((tp, i) => (
              <li
                key={tp.label}
                className={cx(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs',
                  i < 3
                    ? 'border-sky-200 bg-sky-50 font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200'
                    : 'border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300',
                )}
                title={t('profile.topics.tooltip', { recent: tp.recent, previous: tp.previous })}
              >
                {tp.label}
                {tp.trend === 'up' && <TrendingUp size={12} className="text-green-600 dark:text-green-400" aria-label={t('profile.topics.up')} />}
                {tp.trend === 'down' && <TrendingDown size={12} className="text-neutral-500" aria-label={t('profile.topics.down')} />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {stats.reactionMix.length > 0 && (
        <Section title={t('profile.reactions.title')} aside={<span className="text-[11px] text-neutral-500 tabular-nums">{t('profile.reactions.count', { count: stats.reactions })}</span>}>
          <ReactionMix mix={stats.reactionMix} />
        </Section>
      )}

      {(stats.sentiment != null || relations.length > 0) && (
        <Section title={t('profile.with')}>
          <div className="flex flex-col gap-3">
            {relations.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {relations.map((r) => (
                  <li key={r} className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs dark:bg-neutral-800" title={RELATIONSHIP_LABELS[r]}>
                    {t(`profile.relationPlural.${r}`)} <span className="font-semibold tabular-nums">{stats.relations[r]}</span>
                  </li>
                ))}
              </ul>
            )}
            {stats.sentiment != null && <Sentiment value={stats.sentiment} />}
          </div>
        </Section>
      )}

      {stats.accuracy.length > 0 && (
        <Section title={t('profile.accuracyTitle')}>
          <Accuracy points={stats.accuracy} />
        </Section>
      )}
    </div>
  );
}
