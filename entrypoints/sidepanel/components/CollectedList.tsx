import { Check, Sparkles, X } from 'lucide-react';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PostRecord } from '@/lib/db';
import { t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import { avatarTint, btn, btnGhost, btnPrimary, cx, initials } from '@/lib/ui';
import { countRelations, filterByRelation, RelationBadge, RelationFilterBar, RelationsContext, useRelation, type RelationFilter } from './relations';

const requests = (n: number, batch: number) => Math.ceil(n / Math.max(1, batch));

function Row({
  rec,
  selected,
  focused,
  onToggle,
  onFocus,
}: {
  rec: PostRecord;
  selected: boolean;
  focused: boolean;
  onToggle: () => void;
  onFocus: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const relation = useRelation(rec);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [focused]);

  return (
    <div
      ref={ref}
      onClick={onFocus}
      className={cx(
        'group flex gap-2.5 rounded-lg border bg-white p-2.5 transition-colors dark:bg-neutral-900',
        selected ? 'border-sky-400 bg-sky-50/50 dark:border-sky-700 dark:bg-sky-950/30' : 'border-neutral-200 dark:border-neutral-800',
        focused && 'ring-2 ring-sky-500/40',
      )}
    >
      <button
        role="checkbox"
        aria-checked={selected}
        aria-label={t('panel.collected.select', { name: rec.post.authorName })}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className={cx(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
          selected ? 'border-green-600 bg-green-600 text-white' : 'border-neutral-300 dark:border-neutral-700',
        )}
      >
        {selected && <Check size={11} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold', avatarTint(rec.post.authorName))}>
            {initials(rec.post.authorName)}
          </span>
          <span className="truncate text-xs font-medium">{rec.post.authorName}</span>
          <RelationBadge relation={relation} />
          {rec.post.postedAgo && <span className="shrink-0 text-[11px] text-neutral-500">· {rec.post.postedAgo}</span>}
        </div>
        {rec.post.authorHeadline && <p className="mt-0.5 truncate text-[11px] text-neutral-500">{rec.post.authorHeadline}</p>}
        {rec.post.context && <p className="truncate text-[11px] text-neutral-400">{rec.post.context}</p>}
        {rec.post.text && (
          <p
            className={cx('mt-1 cursor-pointer text-xs leading-relaxed text-neutral-700 dark:text-neutral-300', !expanded && 'line-clamp-2')}
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            title={expanded ? t('panel.collected.collapse') : t('panel.collected.expand')}
          >
            {rec.post.text}
          </p>
        )}
        {rec.post.reshare && (
          <div className="mt-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1.5 dark:border-neutral-800 dark:bg-neutral-900">
            <p className="truncate text-[11px] font-medium text-neutral-600 dark:text-neutral-400">🔁 {rec.post.reshare.authorName}</p>
            <p className={cx('text-xs leading-relaxed text-neutral-700 dark:text-neutral-300', !expanded && 'line-clamp-2')}>{rec.post.reshare.text}</p>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-0.5 opacity-70 group-hover:opacity-100">
        <button
          className={btnGhost}
          aria-label={t('panel.collected.analyze')}
          title={t('panel.collected.analyzeTitle')}
          onClick={(e) => {
            e.stopPropagation();
            void sendToBackground({ type: 'posts:analyze', urns: [rec.urn] });
          }}
        >
          <Sparkles size={14} />
        </button>
        <button
          className={btnGhost}
          aria-label={t('panel.collected.discard')}
          title={t('panel.collected.discardTitle')}
          onClick={(e) => {
            e.stopPropagation();
            void sendToBackground({ type: 'posts:discard', urns: [rec.urn] });
          }}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

/**
 * Post raccolti dal feed e non ancora analizzati: si scorrono in fretta, si
 * scartano quelli inutili e si manda all'analisi solo ciò che interessa.
 * Tastiera: J/K muovono, X seleziona, A analizza, D scarta.
 */
export function CollectedList({ records: all, batchSize }: { records: PostRecord[]; batchSize: number }) {
  const relations = useContext(RelationsContext);
  const [filter, setFilter] = useState<RelationFilter>('all');
  const counts = useMemo(() => countRelations(all, relations), [all, relations]);
  const records = useMemo(() => filterByRelation(all, relations, filter), [all, relations, filter]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState(0);
  const urns = useMemo(() => records.map((r) => r.urn), [records]);

  // Selezione e focus restano coerenti quando la lista cambia.
  useEffect(() => {
    setSelected((s) => new Set([...s].filter((u) => urns.includes(u))));
    setFocus((f) => Math.min(f, Math.max(0, urns.length - 1)));
  }, [urns]);

  const toggle = (urn: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(urn)) next.delete(urn);
      else next.add(urn);
      return next;
    });

  const analyze = (list: string[]) => {
    if (!list.length) return;
    void sendToBackground({ type: 'posts:analyze', urns: list });
    setSelected(new Set());
  };
  const discard = (list: string[]) => {
    if (!list.length) return;
    void sendToBackground({ type: 'posts:discard', urns: list });
    setSelected(new Set());
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const current = urns[focus];
      const key = e.key.toLowerCase();
      if (key === 'j' || e.key === 'ArrowDown') setFocus((f) => Math.min(f + 1, urns.length - 1));
      else if (key === 'k' || e.key === 'ArrowUp') setFocus((f) => Math.max(f - 1, 0));
      else if (key === 'x' && current) toggle(current);
      else if (key === 'a' && current) analyze(selected.size ? [...selected] : [current]);
      else if (key === 'd' && current) discard(selected.size ? [...selected] : [current]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!all.length) return null;
  const sel = [...selected];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium">{t(filter === 'all' ? 'panel.collected.title' : 'panel.collected.titleFiltered', { count: records.length })}</p>
          <p className="text-[11px] text-neutral-500">{t('panel.collected.estimate', { count: requests(records.length, batchSize) })}</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button className={btn} onClick={() => setSelected(sel.length === records.length ? new Set() : new Set(urns))}>
            {sel.length === records.length ? t('panel.collected.none') : t('panel.collected.all')}
          </button>
          <button className={btnPrimary} onClick={() => analyze(urns)}>
            <Sparkles size={12} /> {filter === 'all' ? t('panel.collected.analyzeAll') : t('panel.collected.analyzeThese')}
          </button>
        </div>
      </div>
      <RelationFilterBar value={filter} onChange={setFilter} counts={counts} />

      {records.length === 0 && <p className="py-6 text-center text-xs text-neutral-500">{t('panel.collected.emptyCategory')}</p>}
      {records.map((r, i) => (
        <Row key={r.urn} rec={r} selected={selected.has(r.urn)} focused={i === focus} onToggle={() => toggle(r.urn)} onFocus={() => setFocus(i)} />
      ))}

      <p className="pt-1 text-center text-[10px] text-neutral-400">{t('panel.collected.shortcuts')}</p>

      {sel.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-3 mt-1 flex items-center gap-2 border-t border-neutral-200 bg-white/95 px-3 py-2 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95">
          <span className="text-xs font-medium">{t('panel.collected.selected', { count: sel.length })}</span>
          <span className="flex-1" />
          <button className={btn} onClick={() => discard(sel)}>
            <X size={12} /> {t('panel.collected.discard')}
          </button>
          <button className={btnPrimary} onClick={() => analyze(sel)}>
            <Sparkles size={12} /> {t('panel.collected.analyzeSelected', { count: requests(sel.length, batchSize) })}
          </button>
        </div>
      )}
    </div>
  );
}
