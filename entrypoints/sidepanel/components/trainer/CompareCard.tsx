import { useEffect, useState } from 'react';
import { t } from '@/lib/i18n';
import type { TrainingItem } from '@/lib/memory/trainer-queue';
import { cx } from '@/lib/ui';
import { Avatar, Meta } from '../PostCard';
import { STYLE_LABELS } from './SwipeCard';

/**
 * Confronto A/B: due risposte allo stesso post, si tocca quella che si
 * scriverebbe (tasti A e B). Insegna le preferenze di stile più delle stelle.
 */
export function CompareCard({ pair, onPick, onSkip }: { pair: [TrainingItem, TrainingItem]; onPick: (winner: TrainingItem, loser: TrainingItem) => void; onSkip: () => void }) {
  const [a, b] = pair;
  const [picked, setPicked] = useState<'a' | 'b' | null>(null);

  const pick = (which: 'a' | 'b') => {
    if (picked) return;
    setPicked(which);
    window.setTimeout(() => onPick(which === 'a' ? a : b, which === 'a' ? b : a), 380);
  };

  useEffect(() => {
    setPicked(null);
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key.toLowerCase() === 'a') pick('a');
      else if (e.key.toLowerCase() === 'b') pick('b');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [a.key, b.key]);

  const option = (which: 'a' | 'b', item: TrainingItem) => (
    <button
      type="button"
      onClick={() => pick(which)}
      aria-pressed={picked === which}
      className={cx(
        'group flex w-full items-start gap-2 rounded-lg p-2.5 text-left transition-[box-shadow,background-color,opacity,transform] duration-200',
        picked === which
          ? 'scale-[1.01] bg-green-50 shadow-[0_0_0_2px_var(--color-green-600)] dark:bg-green-950/40'
          : picked
            ? 'opacity-40'
            : 'bg-neutral-50 shadow-[0_0_0_1px_rgba(140,140,140,.25)] hover:bg-white hover:shadow-[0_0_0_2px_var(--color-sky-600)] dark:bg-neutral-800/60 dark:hover:bg-neutral-800',
      )}
    >
      <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold', picked === which ? 'bg-green-600 text-white' : 'bg-white text-neutral-700 shadow-[0_0_0_1px_rgba(140,140,140,.35)] dark:bg-neutral-900 dark:text-neutral-200')}>
        {which.toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-relaxed whitespace-pre-wrap">{item.text}</span>
        {item.style && STYLE_LABELS[item.style] && <span className="mt-1 inline-block rounded-full border border-neutral-200 px-2 py-0.5 text-[10px] text-neutral-500 dark:border-neutral-700">{STYLE_LABELS[item.style]}</span>}
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900" style={{ animation: 'ix-rise 260ms cubic-bezier(.2,.8,.2,1) both' }}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{t('trainer.compare.title')}</span>
        <button type="button" onClick={onSkip} className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 hover:underline dark:hover:text-neutral-100">
          {t('trainer.compare.skip')}
        </button>
      </div>
      <div className="flex items-start gap-2">
        <Avatar name={a.rec.post.authorName} />
        <Meta rec={a.rec} />
      </div>
      <p className="line-clamp-3 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">{a.rec.post.text}</p>
      {option('a', a)}
      {option('b', b)}
      <p className="text-center text-[11px] text-neutral-500">{t('trainer.compare.keys')}</p>
    </div>
  );
}
