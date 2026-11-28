import { MessageSquare, PenLine, Repeat2 } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { t } from '@/lib/i18n';
import type { TrainingItem } from '@/lib/memory/trainer-queue';
import { cx } from '@/lib/ui';
import { Avatar, Meta, PostBody } from '../PostCard';
import { Stars } from './Stars';

export type StarValue = 1 | 2 | 3 | 4 | 5;

export interface SwipeCardHandle {
  like: () => void;
  dislike: () => void;
  rate: (n: StarValue) => void;
  skipStars: () => void;
}

/** Etichette tradotte (getter: seguono la lingua corrente). */
export const STYLE_LABELS: Record<string, string> = Object.defineProperties(
  {},
  Object.fromEntries(['question', 'insight', 'praise', 'story', 'humor', 'support'].map((k) => [k, { enumerable: true, get: () => t(`trainer.style.${k}`) }])),
);

/** Oltre questa distanza (px) lo swipe vale come decisione. */
const THRESHOLD = 90;
const LEAVE_MS = 320;

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Carta dell'allenamento. Solo quella in cima è interattiva: trascinamento con
 * timbri SÌ/NO, poi (sul sì) le stelle, poi l'uscita di lato.
 */
export function SwipeCard({
  item,
  depth,
  onDone,
  onCorrect,
  onPhase,
  ref,
}: {
  item: TrainingItem;
  depth: number;
  onDone: (liked: boolean, stars?: StarValue) => void;
  /** «Correggila tu»: la versione dell'utente al posto della proposta. */
  onCorrect?: (text: string) => void;
  onPhase?: (phase: 'idle' | 'stars' | 'leaving') => void;
  ref?: Ref<SwipeCardHandle>;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhaseState] = useState<'idle' | 'stars' | 'leaving'>('idle');
  const [stars, setStars] = useState(0);
  const [exit, setExit] = useState<0 | 1 | -1>(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const start = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const top = depth === 0;
  // Una sola decisione per carta: tasti o click ripetuti durante l'attesa non contano.
  const decided = useRef(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const setPhase = (p: typeof phase) => {
    setPhaseState(p);
    onPhase?.(p);
  };

  const leave = (dir: 1 | -1, liked: boolean, value?: StarValue) => {
    setPhase('leaving');
    setExit(dir);
    later(() => onDone(liked, value), reducedMotion() ? 120 : LEAVE_MS);
  };

  const saveCorrection = () => {
    if (decided.current || !draft.trim()) return;
    decided.current = true;
    setEditing(false);
    setPhase('leaving');
    setExit(1);
    later(() => onCorrect?.(draft.trim()), reducedMotion() ? 120 : LEAVE_MS);
  };

  const like = () => {
    if (phase !== 'idle' || decided.current || editing) return;
    setDx(0);
    setPhase('stars');
  };
  const dislike = () => {
    if (decided.current || editing) return;
    decided.current = true;
    leave(-1, false);
  };
  const rate = (n: StarValue) => {
    if (decided.current) return;
    decided.current = true;
    setStars(n);
    setPhase('stars');
    // Il tempo di vedere lo scatto delle stelle, poi la carta vola via.
    later(() => leave(1, true, n), reducedMotion() ? 150 : 520 + n * 40);
  };
  const skipStars = () => {
    if (phase !== 'stars' || decided.current) return;
    decided.current = true;
    leave(1, true);
  };

  useImperativeHandle(ref, () => ({ like, dislike, rate, skipStars }));

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!top || phase !== 'idle' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, textarea')) return;
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* puntatore già rilasciato: si continua senza cattura */
    }
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDx(e.clientX - start.current.x);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setDragging(false);
    const dist = e.clientX - s.x;
    const velocity = dist / Math.max(1, performance.now() - s.t);
    if (dist > THRESHOLD || (velocity > 0.6 && dist > 30)) like();
    else if (dist < -THRESHOLD || (velocity < -0.6 && dist < -30)) dislike();
    else setDx(0);
  };

  // Posizione: in cima segue il dito; dietro, scalata e abbassata come un mazzo.
  const reduce = reducedMotion();
  let transform: string;
  let opacity = 1;
  if (exit) {
    transform = reduce ? 'none' : `translateX(${exit * 140}%) rotate(${exit * 18}deg)`;
    opacity = 0;
  } else if (top) {
    transform = `translateX(${dx}px) rotate(${Math.max(-14, Math.min(14, dx / 18))}deg)`;
  } else {
    transform = `translateY(${depth * 10}px) scale(${1 - depth * 0.045})`;
    opacity = depth > 1 ? 0.6 : 1;
  }
  const yes = phase === 'idle' ? Math.max(0, Math.min(1, dx / THRESHOLD)) : 0;
  const no = Math.max(0, Math.min(1, -dx / THRESHOLD));
  const ActionIcon = item.action === 'repost' ? Repeat2 : MessageSquare;

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-hidden={!top}
      className={cx(
        'rounded-lg bg-white shadow-[0_0_0_1px_rgba(140,140,140,.2)] select-none dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]',
        top ? 'relative cursor-grab touch-pan-y active:cursor-grabbing' : 'pointer-events-none absolute inset-0 overflow-hidden',
        top && phase === 'stars' && 'shadow-[0_0_0_2px_var(--color-green-600),0_6px_20px_rgba(1,117,79,.14)]',
        top && dragging && 'shadow-[0_0_0_1px_rgba(140,140,140,.2),0_10px_28px_rgba(0,0,0,.14)]',
      )}
      style={{
        transform,
        opacity,
        zIndex: 10 - depth,
        transition: dragging ? 'none' : `transform ${exit ? LEAVE_MS : 300}ms cubic-bezier(.2,.8,.2,1), opacity ${exit ? LEAVE_MS : 300}ms ease-out, box-shadow 200ms`,
      }}
    >
      <div className={cx('relative flex flex-col gap-3 p-3 transition-opacity duration-300', depth > 1 && 'opacity-0')}>
        {/* Timbri: compaiono man mano che si trascina. */}
        <span
          className="pointer-events-none absolute top-3 left-3 z-10 -rotate-12 rounded-md border-2 border-green-600 bg-white/90 px-2 py-0.5 text-[16px] font-bold tracking-wider text-green-600 dark:bg-neutral-900/90 dark:border-green-400 dark:text-green-400"
          style={{ opacity: yes, transform: `rotate(-12deg) scale(${0.85 + yes * 0.15})`, transition: dragging ? 'none' : 'opacity 250ms ease-out' }}
        >
          {t('trainer.card.yes')}
        </span>
        <span
          className="pointer-events-none absolute top-3 right-3 z-10 rotate-12 rounded-md border-2 border-red-600 bg-white/90 px-2 py-0.5 text-[16px] font-bold tracking-wider text-red-600 dark:bg-neutral-900/90 dark:border-red-400 dark:text-red-400"
          style={{ opacity: no, transform: `rotate(12deg) scale(${0.85 + no * 0.15})`, transition: dragging ? 'none' : 'opacity 250ms ease-out' }}
        >
          {t('trainer.card.no')}
        </span>

        <div className="flex items-start gap-2">
          <Avatar name={item.rec.post.authorName} />
          <Meta rec={item.rec} />
        </div>
        {/* «Mostra tutto» espande il post (e l'eventuale post ricondiviso): il click sul pulsante non avvia lo swipe. */}
        <PostBody post={item.rec.post} />

        <div className="flex items-start gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[10px] font-semibold text-white dark:bg-sky-300 dark:text-neutral-950">
            {t('trainer.card.you')}
          </div>
          {editing ? (
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <textarea
                className="min-h-28 w-full resize-y rounded-lg rounded-tl-none border border-sky-600 bg-white px-3 py-2 text-[13px] leading-relaxed outline-none focus:shadow-[0_0_0_1px_var(--color-sky-600)] dark:bg-neutral-900"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoFocus
                aria-label={t('trainer.correct.label')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveCorrection();
                  if (e.key === 'Escape') setEditing(false);
                  e.stopPropagation();
                }}
              />
              <div className="flex items-center justify-end gap-1.5">
                <span className="mr-auto text-[10px] text-neutral-500">{t('trainer.correct.hint')}</span>
                <button type="button" className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800" onClick={() => { setEditing(false); setDraft(item.text); }}>
                  {t('trainer.correct.cancel')}
                </button>
                <button type="button" className="rounded-full bg-sky-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 disabled:opacity-40 dark:bg-sky-300 dark:text-neutral-950" onClick={saveCorrection} disabled={!draft.trim()}>
                  {t('trainer.correct.save')}
                </button>
              </div>
            </div>
          ) : (
            <div className="min-w-0 flex-1 rounded-lg rounded-tl-none bg-neutral-100 px-3 py-2 dark:bg-neutral-800">
              <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-neutral-900 dark:text-neutral-100">{item.text}</p>
            </div>
          )}
        </div>

        {phase === 'stars' || exit === 1 ? (
          <div className="flex flex-col items-center gap-1 pt-0.5" style={{ animation: 'ix-rise 240ms cubic-bezier(.2,.8,.2,1) both' }}>
            <Stars value={stars} onPick={rate} disabled={phase === 'leaving'} />
            <button
              type="button"
              className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 hover:underline dark:hover:text-neutral-100"
              onClick={skipStars}
              disabled={phase === 'leaving'}
            >
              {t('trainer.card.skipStars')}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2 py-0.5 dark:border-neutral-800">
              <ActionIcon size={11} /> {item.action === 'repost' ? t('trainer.card.repost') : t('trainer.card.comment')}
            </span>
            {item.style && STYLE_LABELS[item.style] && (
              <span className="rounded-full border border-neutral-200 px-2 py-0.5 dark:border-neutral-800">{STYLE_LABELS[item.style]}</span>
            )}
            {top && onCorrect && !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1 rounded-full border border-sky-600/40 px-2 py-0.5 font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950"
                title={t('trainer.correct.title')}
              >
                <PenLine size={11} /> {t('trainer.correct.button')}
              </button>
            )}
            <span className="ml-auto text-neutral-500">{item.primary ? t('trainer.card.primary') : t('trainer.card.variant')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
