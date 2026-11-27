import { CirclePause, Loader2, Radio } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { RuntimeStatus } from '@/lib/settings';
import { cx } from '@/lib/ui';

export type PipelineState = 'paused' | 'analyzing' | 'listening' | 'idle';

function Step({ value, label, active }: { value: number; label: string; active?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center">
      <span className={cx('text-sm font-semibold tabular-nums', active ? 'text-sky-600 dark:text-sky-400' : 'text-neutral-900 dark:text-neutral-100')}>
        {value}
      </span>
      <span className="truncate text-[10px] tracking-wide text-neutral-500 uppercase">{label}</span>
    </div>
  );
}

const Arrow = () => <span className="text-neutral-300 dark:text-neutral-700">→</span>;

function Switch({
  label,
  on,
  onChange,
  disabled,
  title,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <label
      className={cx('flex cursor-pointer items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400', disabled && !on && 'cursor-not-allowed opacity-50')}
      title={title}
    >
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled && !on}
        onClick={() => onChange(!on)}
        className={cx('relative h-4 w-7 shrink-0 rounded-full transition-colors', on ? 'bg-sky-600' : 'bg-neutral-300 dark:bg-neutral-700')}
      >
        <span className={cx('absolute top-0.5 left-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform', on && 'translate-x-3')} />
      </button>
      {label}
    </label>
  );
}

export function StatusStrip({
  status,
  state,
  collected,
  proposals,
  autoAnalysis,
  onAutoAnalysis,
  autoscroll,
  onAutoscroll,
  autoscrollDisabled,
}: {
  status: RuntimeStatus;
  state: PipelineState;
  collected: number;
  proposals: number;
  autoAnalysis: boolean;
  onAutoAnalysis: (on: boolean) => void;
  autoscroll: boolean;
  onAutoscroll: (on: boolean) => void;
  autoscrollDisabled: boolean;
}) {
  const badge = {
    paused: { icon: <CirclePause size={12} />, text: t('panel.status.paused'), cls: 'text-amber-700 dark:text-amber-400' },
    analyzing: { icon: <Loader2 size={12} className="animate-spin" />, text: t('panel.status.analyzing'), cls: 'text-sky-700 dark:text-sky-400' },
    listening: { icon: <Radio size={12} />, text: autoAnalysis ? t('panel.status.listeningAuto') : t('panel.status.listeningManual'), cls: 'text-green-700 dark:text-green-400' },
    idle: { icon: <Radio size={12} />, text: t('panel.status.idle'), cls: 'text-neutral-500' },
  }[state];

  return (
    <div className="relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
      {state === 'analyzing' && (
        <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-sky-100 dark:bg-sky-950">
          <div className="h-full w-1/3 animate-[progress_1.2s_ease-in-out_infinite] bg-sky-500" />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 px-2.5 pt-2">
        <span className={cx('flex items-center gap-1.5 text-xs font-medium', badge.cls)}>
          {badge.icon}
          {badge.text}
        </span>
        <span className="text-[11px] text-neutral-500 tabular-nums">{t('panel.status.seen', { count: status.seen })}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-center gap-1 px-2.5 pt-1.5 pb-2">
        <Step value={collected} label={t('panel.status.collected')} />
        <Arrow />
        <Step value={status.queued} label={t('panel.status.queued')} />
        <Arrow />
        <Step value={status.analyzing} label={t('panel.status.analyzingStep')} active={status.analyzing > 0} />
        <Arrow />
        <Step value={proposals} label={t('panel.status.proposals')} />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800">
        <Switch
          label={t('panel.status.autoAnalysis')}
          on={autoAnalysis}
          onChange={onAutoAnalysis}
          title={t('panel.status.autoAnalysisHint')}
        />
        <Switch
          label={t('panel.status.autoscroll')}
          on={autoscroll}
          onChange={onAutoscroll}
          disabled={autoscrollDisabled}
          title={autoscrollDisabled ? t('panel.status.autoscrollNeedsFeed') : t('panel.status.autoscrollHint')}
        />
      </div>
    </div>
  );
}
