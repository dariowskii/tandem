import { t } from '@/lib/i18n';
import { TONE_AXES, type ToneAxes } from '@/lib/memory/profile';

/** Etichette tradotte (getter: seguono la lingua corrente). */
export const AXIS_LABELS = Object.defineProperties(
  {} as Record<keyof ToneAxes, string>,
  Object.fromEntries(TONE_AXES.map((k) => [k, { enumerable: true, get: () => t(`profile.axis.${k}`) }])),
);

const SIZE = 220;
const C = SIZE / 2;
const R = 70;
/** Margine laterale per le etichette degli assi. */
const PAD = 40;

const point = (i: number, r: number) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / TONE_AXES.length;
  return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
};

/** Impronta di stile su 5 assi: anelli sottili, poligono blu, etichette ai vertici. */
export function Radar({ axes, estimate }: { axes: ToneAxes; estimate?: boolean }) {
  const shape = TONE_AXES.map((k, i) => point(i, R * Math.max(0.06, axes[k])).join(',')).join(' ');
  const label = TONE_AXES.map((k) => `${AXIS_LABELS[k]} ${Math.round(axes[k] * 100)}%`).join(', ');
  return (
    <svg viewBox={`${-PAD} 0 ${SIZE + PAD * 2} ${SIZE - 16}`} className="mx-auto block w-full max-w-[300px]" role="img" aria-label={t(estimate ? 'profile.radar.ariaEstimate' : 'profile.radar.aria', { axes: label })}>
      <g transform="translate(0,-4)">
        {[1 / 3, 2 / 3, 1].map((f) => (
          <polygon
            key={f}
            points={TONE_AXES.map((_, i) => point(i, R * f).join(',')).join(' ')}
            className="fill-none stroke-neutral-200 dark:stroke-neutral-800"
            strokeWidth={1}
          />
        ))}
        {TONE_AXES.map((_, i) => {
          const [x, y] = point(i, R);
          return <line key={i} x1={C} y1={C} x2={x} y2={y} className="stroke-neutral-200 dark:stroke-neutral-800" strokeWidth={1} />;
        })}
        <polygon
          points={shape}
          className="fill-sky-600/15 stroke-sky-600 dark:fill-sky-300/20 dark:stroke-sky-300"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeDasharray={estimate ? '4 3' : undefined}
          style={{ transformOrigin: `${C}px ${C}px`, animation: 'ix-radar 700ms cubic-bezier(.16,1,.3,1) both' }}
        />
        {TONE_AXES.map((k, i) => {
          const [x, y] = point(i, R * Math.max(0.06, axes[k]));
          return <circle key={k} cx={x} cy={y} r={2.5} className="fill-sky-600 dark:fill-sky-300" />;
        })}
        {TONE_AXES.map((k, i) => {
          const [x, y] = point(i, R + 18);
          const anchor = Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end';
          return (
            <text
              key={k}
              x={x + (anchor === 'start' ? -6 : anchor === 'end' ? 6 : 0)}
              y={y + 4}
              textAnchor={anchor}
              className="fill-neutral-600 text-[11px] font-medium dark:fill-neutral-400"
            >
              {AXIS_LABELS[k]}
            </text>
          );
        })}
      </g>
    </svg>
  );
}
