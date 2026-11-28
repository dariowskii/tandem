import { useEffect, useState } from 'react';
import { t } from '@/lib/i18n';
import { REJECT_REASONS } from '@/lib/memory/training';
import { sendToBackground } from '@/lib/messaging';
import { cx } from '@/lib/ui';

/** Quanto resta visibile «Perché no?» se non lo si tocca. */
const VISIBLE_MS = 9000;

/**
 * «Perché no?» dopo uno scarto: motivi da toccare (anche più di uno), salvati
 * subito. Non blocca: la carta successiva è già pronta.
 */
export function ReasonsBar({ rejected, onClose }: { rejected: { urn: string; text: string; at: number }; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    setPicked([]);
    const timer = window.setTimeout(onClose, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [rejected.at]);

  const toggle = (r: string) => {
    const next = picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r];
    setPicked(next);
    void sendToBackground({ type: 'train:reasons', urn: rejected.urn, text: rejected.text, reasons: next });
  };

  return (
    <div className="rounded-lg bg-white p-2.5 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900" style={{ animation: 'ix-rise 240ms cubic-bezier(.2,.8,.2,1) both' }} role="group" aria-label={t('trainer.reasons.title')}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold">{t('trainer.reasons.title')}</span>
        <span className="text-[10px] text-neutral-500">{picked.length ? t('trainer.reasons.saved') : t('trainer.reasons.hint')}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {REJECT_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={picked.includes(r)}
            onClick={() => toggle(r)}
            className={cx(
              'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              picked.includes(r) ? 'bg-red-600 text-white dark:bg-red-500' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700',
            )}
          >
            {t(`trainer.reasons.${r}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
