import {
  Brain,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Heart,
  Inbox,
  Languages,
  Lightbulb,
  Loader2,
  MessageSquare,
  Sparkles,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { getLocale, hasKey, t } from '@/lib/i18n';
import { traceItem, traceToText, type TraceKind, type TraceRun, type TraceStatus, type TraceStep } from '@/lib/trace';
import { btn, cx, useStorageItem } from '@/lib/ui';

const KIND_ICON: Record<TraceKind, LucideIcon> = {
  batch: Sparkles,
  capture: Inbox,
  comment: MessageSquare,
  persona: UserRound,
  synthesis: Brain,
  cv: FileText,
  ideas: Lightbulb,
  translate: Languages,
  interaction: Heart,
};

const KIND_TINT: Record<TraceKind, string> = {
  batch: 'bg-sky-600 text-white',
  capture: 'bg-neutral-500 text-white',
  comment: 'bg-indigo-600 text-white',
  persona: 'bg-violet-600 text-white',
  synthesis: 'bg-violet-600 text-white',
  cv: 'bg-teal-700 text-white',
  ideas: 'bg-amber-600 text-white',
  translate: 'bg-cyan-700 text-white',
  interaction: 'bg-rose-600 text-white',
};

const STATUS_TONE: Record<TraceStatus, string> = {
  running: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:ring-sky-900',
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900',
  warn: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900',
  error: 'bg-red-50 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900',
};

const FILTERS = ['all', 'batch', 'capture', 'comment', 'other'] as const;
type Filter = (typeof FILTERS)[number];

const time = (at: number) => new Date(at).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dur = (ms?: number) => (ms == null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
/** Etichetta tradotta se esiste, altrimenti il testo così com'è (es. una query). */
const label = (prefix: string, key: string) => (hasKey(`${prefix}.${key}`) ? t(`${prefix}.${key}`) : key);

function runTitle(r: TraceRun): string {
  const n = Number(r.title);
  switch (r.kind) {
    case 'batch':
      return t('options.trace.title.batch', { count: n });
    case 'capture':
      return t('options.trace.title.capture', { count: n });
    case 'comment':
      return t('options.trace.title.comment', { name: r.title });
    case 'interaction':
      return t(`options.trace.title.interaction.${hasKey(`options.trace.title.interaction.${r.title}`) ? r.title : 'comment'}`);
    case 'ideas':
      return r.title === 'ideas' ? t('options.trace.title.ideas') : t('options.trace.title.ideasOn', { hint: r.title });
    default:
      return t(`options.trace.title.${r.kind}`);
  }
}

/** Un passaggio: pillola cliccabile; i dettagli (query, esempi, risultati) si aprono sotto. */
function StepDetails({ step }: { step: TraceStep }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-md bg-neutral-50 p-3 text-xs dark:bg-neutral-900/60">
      {step.summary && <p className="font-medium text-neutral-700 dark:text-neutral-300">{step.summary}</p>}
      {(step.groups ?? []).map((g, gi) => (
        <div key={gi} className="flex flex-col gap-1">
          <p className="font-semibold text-neutral-800 dark:text-neutral-200">
            {step.key === 'semantic' || step.key === 'memory' ? (
              <>
                <span className="mr-1 font-normal text-neutral-500">{t('options.trace.query')}</span>«{g.title}»
              </>
            ) : (
              label('options.trace.group', g.title)
            )}
          </p>
          {g.items.length ? (
            <ul className="flex flex-col gap-1 border-l-2 border-neutral-200 pl-2.5 dark:border-neutral-700">
              {g.items.map((it, ii) => (
                <li key={ii} className="leading-snug">
                  <span className="text-neutral-800 dark:text-neutral-200">{it.text}</span>
                  {it.meta && <span className="ml-1.5 text-neutral-500 tabular-nums">{it.meta}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-500">{t('options.trace.noItems')}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function Run({ run }: { run: TraceRun }) {
  const [open, setOpen] = useState<number | null>(null);
  const Icon = KIND_ICON[run.kind];
  return (
    <li className="relative grid grid-cols-[58px_28px_1fr] gap-x-2">
      <time className="pt-1 text-right text-[11px] text-neutral-500 tabular-nums">{time(run.at)}</time>
      <span className="relative flex justify-center">
        <span className="absolute top-7 bottom-[-12px] w-px bg-neutral-200 dark:bg-neutral-800" aria-hidden="true" />
        <span className={cx('relative z-[1] grid size-6 place-items-center rounded-full', KIND_TINT[run.kind])}>
          {run.status === 'running' ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
        </span>
      </span>
      <div className="min-w-0 pb-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[13px] font-semibold">{runTitle(run)}</span>
          <span className={cx('rounded-full px-1.5 py-px text-[10px] font-semibold ring-1', STATUS_TONE[run.status])}>{t(`options.trace.status.${run.status}`)}</span>
          {run.ms ? <span className="text-[11px] text-neutral-500 tabular-nums">{dur(run.ms)}</span> : null}
        </div>
        {run.error && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{run.error}</p>}
        {run.steps.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {run.steps.map((s, i) => (
              <Fragment key={i}>
                {i > 0 && <ChevronRight size={12} className="text-neutral-400" aria-hidden="true" />}
                <button
                  type="button"
                  aria-expanded={open === i}
                  onClick={() => setOpen(open === i ? null : i)}
                  className={cx(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 transition-colors',
                    STATUS_TONE[s.status],
                    open === i && 'ring-2',
                  )}
                  title={s.summary}
                >
                  {label('options.trace.step', s.key)}
                  {s.summary && s.key !== 'result' && <span className="opacity-70">· {s.summary.split(' · ')[0]}</span>}
                  {s.ms != null && <span className="opacity-60 tabular-nums">{dur(s.ms)}</span>}
                </button>
              </Fragment>
            ))}
          </div>
        )}
        {open != null && run.steps[open] && (
          <div className="mt-2">
            <StepDetails step={run.steps[open]!} />
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Attività della sessione, a blocchi: cosa ha fatto Tandem passo per passo
 * (post raccolti, esempi cercati in memoria con la query e i risultati, modello,
 * esiti). Si azzera alla chiusura del browser; si può copiare o scaricare prima.
 */
export function SessionTimeline() {
  const [runs, setRuns] = useStorageItem(traceItem);
  const [filter, setFilter] = useState<Filter>('all');
  const [copied, setCopied] = useState(false);
  const all = [...(runs ?? [])].reverse();
  const shown = all.filter((r) => filter === 'all' || r.kind === filter || (filter === 'other' && !['batch', 'capture', 'comment'].includes(r.kind)));

  const copy = async () => {
    await navigator.clipboard.writeText(traceToText(runs ?? [], (at) => new Date(at).toLocaleString(getLocale())));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  const download = () => {
    const blob = new Blob([JSON.stringify(runs ?? [], null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tandem-session-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold">{t('options.trace.heading')}</h2>
          <p className="mt-0.5 max-w-prose text-xs text-neutral-500">{t('options.trace.sub')}</p>
        </div>
        <div className="flex gap-1.5">
          <button className={btn} onClick={() => void copy()} disabled={!all.length}>
            <Copy size={12} /> {copied ? t('options.trace.copied') : t('options.trace.copy')}
          </button>
          <button className={btn} onClick={download} disabled={!all.length}>
            <Download size={12} /> {t('options.trace.download')}
          </button>
          <button className={btn} onClick={() => void setRuns([])} disabled={!all.length} aria-label={t('options.trace.clear')} title={t('options.trace.clear')}>
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1" role="tablist" aria-label={t('options.trace.filterLabel')}>
        {FILTERS.map((f) => {
          const count = f === 'all' ? all.length : all.filter((r) => r.kind === f || (f === 'other' && !['batch', 'capture', 'comment'].includes(r.kind))).length;
          return (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={cx(
                'rounded-full px-2.5 py-1 text-xs font-medium',
                filter === f ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300',
              )}
            >
              {t(`options.trace.filter.${f}`)} <span className="opacity-60 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
      {shown.length ? (
        <ol className="max-h-[560px] overflow-y-auto pr-1">
          {shown.map((r) => (
            <Run key={r.id} run={r} />
          ))}
        </ol>
      ) : (
        <p className="rounded-md bg-neutral-50 px-3 py-6 text-center text-[13px] text-neutral-500 dark:bg-neutral-900/60">{t('options.trace.empty')}</p>
      )}
    </section>
  );
}
