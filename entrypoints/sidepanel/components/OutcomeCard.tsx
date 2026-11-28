import { MessageCircleReply, MinusCircle, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { listInteractions, pendingOutcomes } from '@/lib/memory/store';
import type { Interaction, Outcome } from '@/lib/memory/types';
import { sendToBackground } from '@/lib/messaging';
import { dbVersionItem } from '@/lib/settings';
import { cx, useStorageItem } from '@/lib/ui';

const OPTIONS: { id: Outcome; icon: typeof UserPlus; tone: string }[] = [
  { id: 'replies', icon: MessageCircleReply, tone: 'hover:bg-sky-50 hover:text-sky-800 dark:hover:bg-sky-950 dark:hover:text-sky-200' },
  { id: 'connection', icon: UserPlus, tone: 'hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950 dark:hover:text-emerald-200' },
  { id: 'none', icon: MinusCircle, tone: 'hover:bg-neutral-100 dark:hover:bg-neutral-800' },
];

function ago(at: number): string {
  const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
  const h = Math.round((at - Date.now()) / 3_600_000);
  return Math.abs(h) < 24 ? rtf.format(h, 'hour') : rtf.format(Math.round(h / 24), 'day');
}

/**
 * «Com'è andata?»: per i commenti pubblicati da almeno mezza giornata,
 * l'utente dice se hanno portato risposte, un nuovo contatto o niente.
 * Ciò che funziona davvero pesa di più negli esempi futuri.
 */
export function OutcomeCard({ profileId }: { profileId: string }) {
  const [version] = useStorageItem(dbVersionItem);
  const [pending, setPending] = useState<Interaction[]>([]);
  const [done, setDone] = useState<Record<string, Outcome>>({});

  useEffect(() => {
    void listInteractions(profileId, ['comment', 'repost']).then((list) => setPending(pendingOutcomes(list)));
  }, [profileId, version]);

  const visible = pending.filter((i) => !done[i.id]).slice(0, 5);
  if (!visible.length) return null;

  const mark = (i: Interaction, outcome: Outcome) => {
    setDone((d) => ({ ...d, [i.id]: outcome }));
    void sendToBackground({ type: 'interaction:outcome', id: i.id, outcome });
  };

  return (
    <section className="flex flex-col gap-2 rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]" aria-label={t('panel.outcome.title')}>
      <div>
        <h3 className="text-[14px] font-semibold">{t('panel.outcome.title')}</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">{t('panel.outcome.hint')}</p>
      </div>
      <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
        {visible.map((i) => (
          <li key={i.id} className="flex flex-col gap-1.5 py-2" style={{ animation: 'ix-rise 220ms cubic-bezier(.2,.8,.2,1) both' }}>
            <p className="text-[11px] text-neutral-500">
              {t('panel.outcome.to', { author: i.context.author })} · {ago(i.at)}
            </p>
            <p className="line-clamp-2 text-[13px] leading-snug">{i.text}</p>
            <div className="flex flex-wrap gap-1">
              {OPTIONS.map(({ id, icon: Icon, tone }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => mark(i, id)}
                  className={cx('inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-700 transition-colors dark:border-neutral-700 dark:text-neutral-300', tone)}
                >
                  <Icon size={12} /> {t(`panel.outcome.${id}`)}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
