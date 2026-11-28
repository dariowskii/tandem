import { Bookmark, Brain, Crown, Flame, Lightbulb, Lock, Palette, PenLine, Sparkle, Star, Target, ThumbsDown, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getLocale, t } from '@/lib/i18n';
import type { BadgeId, Progress } from '@/lib/memory/gamification';
import { cx } from '@/lib/ui';

const BADGE_ICON: Record<BadgeId, LucideIcon> = {
  firstSwipe: Sparkle,
  dailyGoal: Target,
  streak3: Flame,
  streak7: Flame,
  streak30: Crown,
  stars50: Star,
  critic: ThumbsDown,
  stylist: Palette,
  firstRule: Lightbulb,
  fiveRules: Brain,
  ownVoice: PenLine,
  curator: Bookmark,
};

const BADGE_TINT: Record<BadgeId, string> = {
  firstSwipe: 'bg-sky-600',
  dailyGoal: 'bg-emerald-600',
  streak3: 'bg-orange-600',
  streak7: 'bg-red-600',
  streak30: 'bg-amber-500',
  stars50: 'bg-amber-500',
  critic: 'bg-slate-600',
  stylist: 'bg-fuchsia-600',
  firstRule: 'bg-yellow-500',
  fiveRules: 'bg-violet-600',
  ownVoice: 'bg-indigo-600',
  curator: 'bg-teal-600',
};

const fmt = (n: number) => new Intl.NumberFormat(getLocale()).format(Math.round(n));

/** Anello di avanzamento del livello, con il numero al centro. */
function LevelRing({ level, progress }: { level: number; progress: number }) {
  const R = 20;
  const C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0" aria-hidden="true">
      <circle cx="24" cy="24" r={R} fill="none" strokeWidth="4" className="stroke-neutral-200 dark:stroke-neutral-800" />
      <circle
        cx="24"
        cy="24"
        r={R}
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - progress)}
        transform="rotate(-90 24 24)"
        className="stroke-sky-600 transition-[stroke-dashoffset] duration-700 ease-out dark:stroke-sky-300"
      />
      <text x="24" y="29" textAnchor="middle" className="fill-current text-[15px] font-bold">
        {level}
      </text>
    </svg>
  );
}

/**
 * Livello, punti, sintonia e badge dell'allenamento. Un badge o un livello
 * appena raggiunti si annunciano per qualche secondo.
 */
export function LevelCard({ progress, profileId, ready }: { progress: Progress; profileId: string; ready: boolean }) {
  const { level, badges, attunement } = progress;
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const earned = badges.filter((b) => b.earned);

  // Novità rispetto all'ultima volta (per profilo, solo in questo browser).
  const seen = useRef<{ level: number; badges: Set<string> } | null>(null);
  useEffect(() => {
    // Prima che arrivino i dati tutto sembrerebbe nuovo: si confronta solo a caricamento finito.
    if (!ready) return;
    const key = `tandem:train-seen:${profileId}`;
    let stored: { level: number; badges: string[] } | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      /* niente: si parte da qui */
    }
    const prev = seen.current ?? (stored ? { level: stored.level, badges: new Set(stored.badges) } : null);
    const now = { level: level.level, badges: new Set(earned.map((b) => b.id)) };
    if (prev) {
      const fresh = earned.find((b) => !prev.badges.has(b.id));
      if (fresh) setToast(t('trainer.levels.newBadge', { badge: t(`trainer.badges.${fresh.id}.name`) }));
      else if (now.level > prev.level) setToast(t('trainer.levels.levelUp', { level: now.level, name: t(`trainer.levels.names.${now.level}`) }));
    }
    seen.current = now;
    try {
      localStorage.setItem(key, JSON.stringify({ level: now.level, badges: [...now.badges] }));
    } catch {
      /* storage non disponibile */
    }
  }, [level.level, earned.length, profileId, ready]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <section className="flex flex-col gap-2.5 rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]" aria-label={t('trainer.levels.aria')}>
      <div className="flex items-center gap-3">
        <LevelRing level={level.level} progress={level.progress} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14px] font-semibold">{t(`trainer.levels.names.${level.level}`)}</span>
            <span className="shrink-0 text-[11px] text-neutral-500 tabular-nums">
              {level.to == null ? t('trainer.levels.max', { xp: fmt(level.xp) }) : t('trainer.levels.xp', { xp: fmt(level.xp), next: fmt(level.to) })}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2" title={t('trainer.levels.attunementHint')}>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400">{t('trainer.levels.attunement')}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={attunement} aria-label={t('trainer.levels.attunement')}>
              <div className="h-full rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 transition-[width] duration-700 ease-out" style={{ width: `${attunement}%` }} />
            </div>
            <span className="text-[11px] font-semibold tabular-nums">{attunement}%</span>
          </div>
        </div>
      </div>

      {toast && (
        <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" role="status" style={{ animation: 'ix-rise 320ms cubic-bezier(.2,.8,.2,1) both' }}>
          {toast}
        </p>
      )}

      <button type="button" className="flex items-center gap-1.5 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="flex -space-x-1.5">
          {badges.slice(0, 8).map((b) => {
            const Icon = BADGE_ICON[b.id];
            return (
              <span
                key={b.id}
                className={cx(
                  'grid size-6 place-items-center rounded-full ring-2 ring-white dark:ring-neutral-900',
                  b.earned ? `${BADGE_TINT[b.id]} text-white` : 'bg-neutral-200 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500',
                )}
                title={t(`trainer.badges.${b.id}.name`)}
              >
                <Icon size={12} />
              </span>
            );
          })}
        </span>
        <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">{t('trainer.levels.badges', { earned: earned.length, total: badges.length })}</span>
      </button>

      {open && (
        <ul className="grid grid-cols-1 gap-1.5">
          {badges.map((b) => {
            const Icon = BADGE_ICON[b.id];
            return (
              <li key={b.id} className="flex items-center gap-2.5 rounded-md px-1.5 py-1">
                <span className={cx('relative grid size-8 shrink-0 place-items-center rounded-full', b.earned ? `${BADGE_TINT[b.id]} text-white` : 'bg-neutral-100 text-neutral-400 dark:bg-neutral-800')}>
                  <Icon size={15} />
                  {!b.earned && <Lock size={10} className="absolute -right-0.5 -bottom-0.5 rounded-full bg-white p-px text-neutral-500 dark:bg-neutral-900" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block text-[12px] font-semibold', !b.earned && 'text-neutral-600 dark:text-neutral-400')}>{t(`trainer.badges.${b.id}.name`)}</span>
                  <span className="block text-[11px] leading-snug text-neutral-500">{t(`trainer.badges.${b.id}.desc`, { goal: b.goal })}</span>
                  {!b.earned && b.goal > 1 && (
                    <span className="mt-1 flex items-center gap-1.5">
                      <span className="h-1 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                        <span className="block h-full rounded-full bg-neutral-500" style={{ width: `${(b.value / b.goal) * 100}%` }} />
                      </span>
                      <span className="text-[10px] text-neutral-500 tabular-nums">
                        {b.value}/{b.goal}
                      </span>
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
