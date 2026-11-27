import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cx } from '@/lib/ui';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Carosello orizzontale: scorrimento con snap (trackpad, touch, trascinamento
 * col mouse, frecce, tastiera ← →) e indicatore di pagina con la pillola animata.
 */
export function Carousel({ children, label, slideLabel }: { children: ReactNode; label: string; slideLabel: (n: number, total: number) => string }) {
  const slides = Children.toArray(children);
  const total = slides.length;
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; left: number; t: number; moved: boolean; id: number; from: number } | null>(null);

  const go = (i: number) => {
    const el = track.current;
    const slide = el?.children[Math.max(0, Math.min(total - 1, i))] as HTMLElement | undefined;
    if (el && slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: reduced() ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setCurrent(Math.round(el.scrollLeft / Math.max(1, el.clientWidth + 10))));
    };
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div>
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        className={cx(
          'flex items-start gap-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          dragging ? 'cursor-grabbing snap-none select-none [&_*]:select-none' : 'cursor-grab snap-x snap-mandatory scroll-smooth',
        )}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(current + 1);
          else if (e.key === 'ArrowLeft') go(current - 1);
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button, a, input, textarea')) return;
          drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, t: performance.now(), moved: false, id: e.pointerId, from: current };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          if (!d.moved && Math.abs(dx) < 6) return;
          if (!d.moved) {
            d.moved = true;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            window.getSelection()?.removeAllRanges();
          }
          e.currentTarget.scrollLeft = d.left - dx;
        }}
        onPointerUp={(e) => endDrag(e.clientX, e.pointerId)}
        onPointerCancel={(e) => endDrag(e.clientX, e.pointerId)}
      >
        {slides.map((slide, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={slideLabel(i + 1, total)} className="w-full shrink-0 snap-start">
            {slide}
          </div>
        ))}
      </div>
      {total > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-2.5">
          <button className="grid size-7 place-items-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-neutral-800 dark:hover:text-neutral-100" disabled={current === 0} onClick={() => go(current - 1)} aria-label={t('panel.ideas.prev')}>
            <ChevronLeft size={16} />
          </button>
          <div className="flex items-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                aria-label={slideLabel(i + 1, total)}
                aria-current={i === current}
                onClick={() => go(i)}
                className={cx(
                  'h-2 rounded-full transition-[width,background-color] duration-[400ms] ease-[cubic-bezier(.16,1,.3,1)]',
                  i === current ? 'w-6 bg-sky-600 dark:bg-sky-300' : 'w-2 bg-neutral-300 hover:bg-neutral-400 dark:bg-neutral-700 dark:hover:bg-neutral-500',
                )}
              />
            ))}
          </div>
          <span className="min-w-8 text-center text-[11px] text-neutral-500 tabular-nums" aria-live="polite">
            {current + 1} / {total}
          </span>
          <button className="grid size-7 place-items-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-neutral-800 dark:hover:text-neutral-100" disabled={current === total - 1} onClick={() => go(current + 1)} aria-label={t('panel.ideas.next')}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );

  function endDrag(clientX: number, id: number) {
    const d = drag.current;
    if (!d || d.id !== id) return;
    drag.current = null;
    if (!d.moved) return;
    setDragging(false);
    const dx = clientX - d.x;
    const velocity = dx / Math.max(1, performance.now() - d.t);
    const step = Math.abs(dx) > (track.current?.clientWidth ?? 300) * 0.2 || Math.abs(velocity) > 0.5 ? (dx < 0 ? 1 : -1) : 0;
    go(d.from + step);
    // Il click che segue il rilascio non deve attivare pulsanti o link.
    const el = track.current;
    const swallow = (c: Event) => (c.stopPropagation(), c.preventDefault());
    el?.addEventListener('click', swallow, { capture: true, once: true });
    window.setTimeout(() => el?.removeEventListener('click', swallow, { capture: true }), 0);
  }
}
