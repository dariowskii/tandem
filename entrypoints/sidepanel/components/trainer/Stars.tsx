import { Star } from 'lucide-react';
import { useState } from 'react';
import { cx } from '@/lib/ui';

export const STAR_LABELS = ['Per niente', 'Poco', 'Così così', 'Molto', 'È proprio me'] as const;

/** Cinque stelle oro: anteprima al passaggio del mouse, scatto quando una viene scelta. */
export function Stars({ value, onPick, disabled }: { value: number; onPick: (n: 1 | 2 | 3 | 4 | 5) => void; disabled?: boolean }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center" role="radiogroup" aria-label="Quanto ti somiglia" onMouseLeave={() => setHover(0)}>
        {([1, 2, 3, 4, 5] as const).map((n) => {
          const on = n <= shown;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} ${n === 1 ? 'stella' : 'stelle'}: ${STAR_LABELS[n - 1]}`}
              disabled={disabled}
              onMouseEnter={() => setHover(n)}
              onFocus={() => setHover(n)}
              onBlur={() => setHover(0)}
              onClick={() => onPick(n)}
              className="rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              <Star
                size={26}
                strokeWidth={1.75}
                className={cx(
                  'transition-colors duration-150',
                  on ? 'fill-[#c37d16] text-[#c37d16]' : 'fill-transparent text-neutral-300 dark:text-neutral-600',
                )}
                style={value && n <= value ? { animation: `ix-star 420ms cubic-bezier(.16,1,.3,1) ${(n - 1) * 55}ms both` } : undefined}
              />
            </button>
          );
        })}
      </div>
      <span className="h-4 text-[11px] font-medium text-neutral-600 dark:text-neutral-400" aria-live="polite">
        {shown ? STAR_LABELS[shown - 1] : 'Quanto ti somiglia?'}
      </span>
    </div>
  );
}
