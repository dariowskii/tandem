import { Check, MessageSquareQuote } from 'lucide-react';
import { useMemo, useState } from 'react';
import { t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import { pastCommentsItem } from '@/lib/past-comments';
import { btn, btnPrimary, cx, useStorageItem } from '@/lib/ui';

/**
 * Commenti che avevi già pubblicato, trovati nel feed o nella pagina attività:
 * li confermi prima che entrino nella memoria, ognuno con il contesto del post.
 */
export function PastComments() {
  const [all] = useStorageItem(pastCommentsItem);
  const pending = useMemo(() => Object.values(all ?? {}).filter((p) => p.status === 'new').sort((a, b) => b.foundAt - a.foundAt), [all]);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);
  if (!pending.length) return null;

  const selected = pending.filter((p) => !unchecked.has(p.commentUrn)).map((p) => p.commentUrn);
  const visible = expanded ? pending : pending.slice(0, 3);
  const toggle = (urn: string) =>
    setUnchecked((s) => {
      const next = new Set(s);
      if (next.has(urn)) next.delete(urn);
      else next.add(urn);
      return next;
    });

  return (
    <section className="rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]" aria-label={t('panel.past.title', { count: pending.length })}>
      <div className="mb-1 flex items-center gap-2">
        <MessageSquareQuote size={15} className="shrink-0 text-sky-700 dark:text-sky-300" />
        <h3 className="text-[14px] font-semibold">{t('panel.past.title', { count: pending.length })}</h3>
      </div>
      <p className="mb-2.5 text-xs text-neutral-600 dark:text-neutral-400">{t('panel.past.hint')}</p>
      <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
        {visible.map((p) => {
          const on = !unchecked.has(p.commentUrn);
          const excerpt = p.post.text || p.post.reshare?.text || '';
          return (
            <li key={p.commentUrn} className="py-2 first:pt-0">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" className="mt-1 accent-sky-600" checked={on} onChange={() => toggle(p.commentUrn)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] text-neutral-500">
                    {t('panel.past.onPost', { author: p.post.authorName })}
                    {excerpt && ` · ${excerpt.slice(0, 90)}`}
                  </span>
                  <span className={cx('mt-0.5 block text-[13px] leading-snug', !on && 'text-neutral-400 line-through')}>{p.text}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {pending.length > 3 && (
        <button className="mt-1 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300" onClick={() => setExpanded(!expanded)}>
          {expanded ? t('panel.past.less') : t('panel.past.more', { count: pending.length - 3 })}
        </button>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          className={btnPrimary}
          disabled={!selected.length}
          onClick={() => {
            void sendToBackground({ type: 'past:save', commentUrns: selected });
            const rest = pending.map((p) => p.commentUrn).filter((u) => !selected.includes(u));
            if (rest.length) void sendToBackground({ type: 'past:ignore', commentUrns: rest });
            setUnchecked(new Set());
          }}
        >
          <Check size={13} /> {t('panel.past.save', { count: selected.length })}
        </button>
        <button className={btn} onClick={() => void sendToBackground({ type: 'past:ignore', commentUrns: pending.map((p) => p.commentUrn) })}>
          {t('panel.past.ignoreAll')}
        </button>
      </div>
    </section>
  );
}
