import { Check, Flame, GalleryVerticalEnd, Heart, Loader2, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import type { PostRecord } from '@/lib/db';
import { preferenceItem, rulesFrom } from '@/lib/memory/preference';
import { listInteractions } from '@/lib/memory/store';
import { buildTrainingQueue, findPair, ratedKeys, trainingStreak, type TrainingItem } from '@/lib/memory/trainer-queue';
import type { Interaction } from '@/lib/memory/types';
import { sendToBackground } from '@/lib/messaging';
import { dbVersionItem } from '@/lib/settings';
import { btn, btnPrimary, cx, useStorageItem } from '@/lib/ui';
import { SwipeCard, type StarValue, type SwipeCardHandle } from './SwipeCard';
import { LevelCard } from './LevelCard';
import { ReasonsBar } from './ReasonsBar';
import { CompareCard } from './CompareCard';
import { progressFor } from '@/lib/memory/gamification';

/** Obiettivo giornaliero: abbastanza per insegnare qualcosa, poco per stancare. */
const DAILY_GOAL = 10;

type GenState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'done'; count: number } | { kind: 'error'; message: string };

export function Trainer({ records, profileId }: { records: PostRecord[]; profileId: string }) {
  const [dbVersion] = useStorageItem(dbVersionItem);
  const [models] = useStorageItem(preferenceItem);
  const [ratings, setRatings] = useState<Interaction[]>([]);
  // Valutazioni di questa sessione: la coda avanza subito, senza aspettare il DB.
  const [session, setSession] = useState<{ key: string; at: number }[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [phase, setPhase] = useState<'idle' | 'stars' | 'leaving'>('idle');
  const [gen, setGen] = useState<GenState>({ kind: 'idle' });
  const [freshRule, setFreshRule] = useState<string | null>(null);
  // Ultima proposta scartata: «Perché no?» resta aperto per qualche secondo.
  const [rejected, setRejected] = useState<{ urn: string; text: string; at: number } | null>(null);
  const topRef = useRef<SwipeCardHandle>(null);

  // Tutto ciò che insegna a Tandem (non solo le valutazioni) conta per livello e badge.
  const [all, setAll] = useState<Interaction[] | null>(null);
  useEffect(() => {
    void listInteractions(profileId).then((list) => {
      setAll(list);
      setRatings(list.filter((i) => i.type === 'rating'));
    });
  }, [profileId, dbVersion]);

  const queue = useMemo(() => {
    const rated = ratedKeys(ratings);
    for (const s of session) rated.add(s.key);
    const items = buildTrainingQueue(records, rated);
    // Le carte saltate tornano in fondo al mazzo.
    return [...items.filter((i) => !skipped.includes(i.key)), ...items.filter((i) => skipped.includes(i.key))];
  }, [records, ratings, session, skipped]);

  const stats = useMemo(() => {
    const dbKeys = ratedKeys(ratings);
    const extra = session.filter((s) => !dbKeys.has(s.key)).map((s) => ({ type: 'rating' as const, at: s.at, updatedAt: s.at }));
    return trainingStreak([...ratings, ...extra]);
  }, [ratings, session]);

  const rulesCount = rulesFrom(models?.[profileId] ?? { bias: 0, weights: {}, samples: 0, likes: 0, updatedAt: 0 }).length;
  const progress = useMemo(() => {
    // Le valutazioni appena date contano subito, prima che arrivino dal database.
    const dbKeys = ratedKeys(ratings);
    const extra = session.filter((s) => !dbKeys.has(s.key)).map((s) => ({ type: 'rating', at: s.at, updatedAt: s.at, rating: { liked: true } }) as Interaction);
    return progressFor([...(all ?? []), ...extra], rulesCount, DAILY_GOAL);
  }, [all, ratings, session, rulesCount]);

  const rules = useMemo(() => rulesFrom(models?.[profileId] ?? { bias: 0, weights: {}, samples: 0, likes: 0, updatedAt: 0 }), [models, profileId]);
  const samples = models?.[profileId]?.samples ?? 0;

  // Quando il modello impara una regola nuova, la si annuncia per qualche secondo.
  const knownRules = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!models) return;
    const labels = rules.map((r) => r.label);
    if (knownRules.current) {
      const added = labels.find((l) => !knownRules.current!.has(l));
      if (added) {
        setFreshRule(added);
        const timer = window.setTimeout(() => setFreshRule(null), 4200);
        knownRules.current = new Set(labels);
        return () => window.clearTimeout(timer);
      }
    }
    knownRules.current = new Set(labels);
  }, [rules, models]);

  const top = queue[0];
  // Ogni 4 decisioni, se c'è una coppia per lo stesso post, un confronto A/B (o quando lo chiede l'utente).
  const [abAsked, setAbAsked] = useState(false);
  const [abSkipped, setAbSkipped] = useState<string[]>([]);
  const pair = useMemo(() => findPair(queue.filter((i) => !abSkipped.includes(i.urn))), [queue, abSkipped]);
  const showCompare = !!pair && (abAsked || (session.length > 0 && session.length % 4 === 3));
  const pickCompare = (winner: TrainingItem, loser: TrainingItem) => {
    setSession((s) => [...s, { key: winner.key, at: Date.now() }, { key: loser.key, at: Date.now() }]);
    setAbAsked(false);
    setRejected(null);
    void sendToBackground({ type: 'train:compare', urn: winner.urn, winner: { text: winner.text, style: winner.style, variant: !winner.primary }, loser: { text: loser.text, style: loser.style, variant: !loser.primary } });
  };

  const decide = (liked: boolean, stars?: StarValue) => {
    if (!top) return;
    setSession((s) => [...s, { key: top.key, at: Date.now() }]);
    setSkipped((s) => s.filter((k) => k !== top.key));
    setPhase('idle');
    setRejected(liked ? null : { urn: top.urn, text: top.text, at: Date.now() });
    void sendToBackground({ type: 'train:rate', urn: top.urn, text: top.text, style: top.style, liked, stars, variant: !top.primary });
  };

  /** «Correggila tu»: la versione dell'utente vale come esempio forte, l'originale come un «no». */
  const correct = (text: string) => {
    if (!top) return;
    setSession((s) => [...s, { key: top.key, at: Date.now() }]);
    setSkipped((s) => s.filter((k) => k !== top.key));
    setPhase('idle');
    setRejected(null);
    void sendToBackground({ type: 'train:correct', urn: top.urn, original: top.text, text, style: top.style, variant: !top.primary });
  };

  const skip = () => {
    if (!top || queue.length < 2 || phase !== 'idle') return;
    setSkipped((s) => [...s.filter((k) => k !== top.key), top.key]);
  };

  const generate = async () => {
    setGen({ kind: 'loading' });
    try {
      const res = (await browser.runtime.sendMessage({ type: 'train:variants', limit: 10 })) as { ok: boolean; count?: number; error?: string } | undefined;
      if (!res) setGen({ kind: 'error', message: t('trainer.gen.noResponse') });
      else if (res.ok) setGen({ kind: 'done', count: res.count ?? 0 });
      else setGen({ kind: 'error', message: res.error ?? t('trainer.gen.unknown') });
    } catch (err) {
      setGen({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  // Tastiera: ← no, → sì, 1–5 stelle (anche direttamente), S salta, Esc salta le stelle.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const card = topRef.current;
      if (!card) return;
      if (e.key === 'ArrowLeft') card.dislike();
      else if (e.key === 'ArrowRight') card.like();
      else if (/^[1-5]$/.test(e.key)) card.rate(Number(e.key) as StarValue);
      else if (e.key === 'Escape') card.skipStars();
      else if (e.key.toLowerCase() === 's') skip();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const analyzable = records.some((r) => r.state === 'analyzed' && r.suggestion && r.suggestion.action !== 'skip' && !r.variants?.length);
  const hasProposals = records.some((r) => r.state === 'analyzed' && (r.suggestion?.action === 'comment' || r.suggestion?.action === 'repost'));
  const goal = Math.min(1, stats.today / DAILY_GOAL);

  return (
    <div className="flex flex-col gap-3">
      <LevelCard progress={progress} profileId={profileId} ready={all !== null && !!models} />
      <section className="flex flex-col gap-2" aria-label={t('trainer.progress')}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold">{t('trainer.title')}</h2>
          {stats.streak > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#b24020] dark:text-[#f5987e]" title={t('trainer.streak.title')}>
              <Flame size={12} className="fill-current" />
              {t('trainer.streak.days', { count: stats.streak })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={DAILY_GOAL}
            aria-valuenow={Math.min(stats.today, DAILY_GOAL)}
            aria-label={t('trainer.today')}
          >
            <div
              className={cx('h-full rounded-full transition-[width] duration-500 ease-out', goal >= 1 ? 'bg-green-600' : 'bg-sky-600 dark:bg-sky-300')}
              style={{ width: `${goal * 100}%` }}
            />
          </div>
          <span className="text-[11px] text-neutral-600 tabular-nums dark:text-neutral-400">
            {t('trainer.todayCount', { count: stats.today, goal: DAILY_GOAL })}
          </span>
        </div>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          {freshRule ? (
            <span key={freshRule} className="inline-flex items-center gap-1 font-medium text-green-700 dark:text-green-400" style={{ animation: 'ix-rise 260ms cubic-bezier(.2,.8,.2,1) both' }}>
              <Sparkles size={12} /> {t('trainer.learned', { rule: freshRule.charAt(0).toLowerCase() + freshRule.slice(1) })}
            </span>
          ) : rules.length ? (
            <>
              {t('trainer.understoodPrefix')}{' '}
              <span className="text-neutral-900 dark:text-neutral-100">{rules.slice(0, 2).map((r) => r.label.toLowerCase()).join(' · ')}</span>
            </>
          ) : samples > 0 ? (
            t('trainer.remaining', { count: Math.max(1, 8 - samples) })
          ) : (
            t('trainer.hint')
          )}
        </p>
      </section>

      {showCompare && pair ? (
        <CompareCard
          pair={pair}
          onPick={pickCompare}
          onSkip={() => {
            setAbSkipped((s) => [...s, pair[0].urn]);
            setAbAsked(false);
          }}
        />
      ) : top ? (
        <>
          <div className="relative pb-5">
            {queue
              .slice(0, 3)
              .reverse()
              .map((item, i, arr) => {
                const depth = arr.length - 1 - i;
                return (
                  <SwipeCard
                    key={item.key}
                    item={item}
                    depth={depth}
                    ref={depth === 0 ? topRef : undefined}
                    onPhase={depth === 0 ? setPhase : undefined}
                    onDone={decide}
                    onCorrect={depth === 0 ? correct : undefined}
                  />
                );
              })}
          </div>

          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              aria-label={t('trainer.dislike.aria')}
              title={t('trainer.dislike.title')}
              onClick={() => topRef.current?.dislike()}
              disabled={phase === 'leaving'}
              className="flex size-13 items-center justify-center rounded-full bg-white text-red-600 shadow-[0_0_0_1px_rgba(140,140,140,.3),0_2px_6px_rgba(0,0,0,.08)] transition-[transform,background-color] hover:bg-red-50 active:scale-90 disabled:opacity-40 dark:bg-neutral-900 dark:text-red-400 dark:hover:bg-red-950"
            >
              <X size={24} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={skip}
              disabled={queue.length < 2 || phase !== 'idle'}
              className="rounded-full px-2 py-1 text-[11px] font-semibold text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-0 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              title={t('trainer.skipTitle')}
            >
              {t('trainer.skip')}
            </button>
            <button
              type="button"
              aria-label={t('trainer.like.aria')}
              title={t('trainer.like.title')}
              onClick={() => topRef.current?.like()}
              disabled={phase !== 'idle'}
              className="flex size-13 items-center justify-center rounded-full bg-white text-green-600 shadow-[0_0_0_1px_rgba(140,140,140,.3),0_2px_6px_rgba(0,0,0,.08)] transition-[transform,background-color] hover:bg-green-50 active:scale-90 disabled:opacity-40 dark:bg-neutral-900 dark:text-green-400 dark:hover:bg-green-950"
            >
              <Heart size={22} strokeWidth={2.5} className="fill-current" />
            </button>
          </div>
          {rejected && <ReasonsBar rejected={rejected} onClose={() => setRejected(null)} />}
          <p className="text-center text-[11px] text-neutral-500">
            {phase === 'stars' ? t('trainer.keys.stars') : t('trainer.keys.swipe', { count: queue.length })}
          </p>
        </>
      ) : (
        <div className="flex flex-col items-center gap-1.5 rounded-lg bg-white px-6 py-8 text-center shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900">
          {stats.today > 0 ? (
            <>
              <span className="flex size-10 items-center justify-center rounded-full bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400">
                <Check size={20} strokeWidth={2.5} />
              </span>
              <p className="mt-1 text-[14px] font-semibold">{t('trainer.allDone.title')}</p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {t('trainer.allDone.body', { count: stats.today })}
              </p>
            </>
          ) : (
            <>
              <GalleryVerticalEnd size={20} className="text-neutral-400" />
              <p className="mt-1 text-[13px] font-medium">{t('trainer.empty.title')}</p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {hasProposals ? t('trainer.empty.withProposals') : t('trainer.empty.withoutProposals')}
              </p>
            </>
          )}
          {analyzable && (
            <button className={cx(btnPrimary, 'mt-3')} onClick={() => void generate()} disabled={gen.kind === 'loading'}>
              {gen.kind === 'loading' ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {gen.kind === 'loading' ? t('trainer.gen.loading') : t('trainer.gen.more')}
            </button>
          )}
        </div>
      )}

      {top && !showCompare && pair && (
        <div className="flex justify-center">
          <button className="text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300" onClick={() => setAbAsked(true)}>
            {t('trainer.compare.ask')}
          </button>
        </div>
      )}
      {top && analyzable && (
        <div className="flex justify-center">
          <button className={btn} onClick={() => void generate()} disabled={gen.kind === 'loading'}>
            {gen.kind === 'loading' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {gen.kind === 'loading' ? t('trainer.gen.loading') : t('trainer.gen.more')}
          </button>
        </div>
      )}
      {gen.kind === 'done' && (
        <p className="text-center text-[11px] text-green-700 dark:text-green-400" role="status">
          {gen.count ? t('trainer.gen.done', { count: gen.count }) : t('trainer.gen.none')}
        </p>
      )}
      {gen.kind === 'error' && (
        <p className="text-center text-[11px] text-red-600 dark:text-red-400" role="alert">
          {t('trainer.gen.error', { message: gen.message })}
        </p>
      )}
    </div>
  );
}
