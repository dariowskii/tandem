/**
 * Animazione «una mano che scrive» per la generazione delle idee di post:
 * un foglio-card in stile LinkedIn, tre righe stilizzate che si scrivono una
 * dopo l'altra e una mano con la penna che le segue. Solo SVG + CSS (nessuna
 * libreria), usata sia nel box di LinkedIn (shadow root) sia nel pannello.
 */

const CYCLE = 5.6; // secondi per un giro completo

interface Line {
  y: number;
  x0: number;
  x1: number;
  /** Finestra temporale (percentuale del ciclo) in cui la riga viene scritta. */
  from: number;
  to: number;
}

const LINES: Line[] = [
  { y: 70, x0: 30, x1: 204, from: 6, to: 32 },
  { y: 94, x0: 30, x1: 178, from: 38, to: 62 },
  { y: 118, x0: 30, x1: 140, from: 68, to: 84 },
];

interface Word {
  d: string;
  /** Finestra temporale della parola (percentuale del ciclo), proporzionale alla sua posizione nella riga. */
  from: number;
  to: number;
}

/**
 * Riga «scritta a mano»: parole fatte di onde morbide (curve quadratiche lisce)
 * separate da spazi. Ogni parola è un tratto a sé, scritto mentre la mano ci passa sopra.
 * Deterministica: stessa forma a ogni rendering.
 */
function words(line: Line, seed: number): Word[] {
  const out: Word[] = [];
  let x = line.x0;
  let n = 0;
  let rnd = seed;
  const next = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
  const time = (px: number) => +(line.from + ((px - line.x0) / (line.x1 - line.x0)) * (line.to - line.from)).toFixed(2);
  while (x < line.x1 - 6) {
    const end = Math.min(line.x1, x + 18 + Math.round(next() * 26));
    let d = `M${x} ${line.y}`;
    let first = true;
    for (let cx = x; cx < end - 2; cx += 7) {
      const amp = (3.5 + next() * 2.5).toFixed(1);
      const step = Math.min(7, end - cx);
      d += first ? `q${step / 2} ${-amp} ${step} 0` : `t${step} 0`;
      first = false;
    }
    out.push({ d, from: time(x), to: time(end) });
    x = end + 6 + (n++ % 3 === 2 ? 4 : 0);
  }
  return out;
}

const WORDS = LINES.map((l, i) => words(l, 7 + i * 13)).flat();

/** Keyframe della mano: segue ogni riga da sinistra a destra, si alza tra una riga e l'altra. */
function handKeyframes(): string {
  const [a, b, c] = LINES as [Line, Line, Line];
  const at = (p: number, x: number, y: number, lift = 0) => `${p}% { transform: translate(${x}px, ${y - lift}px) rotate(${lift ? -6 : 0}deg); }`;
  return [
    at(0, a.x0, a.y, 10),
    at(a.from, a.x0, a.y),
    at(a.to, a.x1, a.y),
    at(a.to + 3, (a.x1 + b.x0) / 2, (a.y + b.y) / 2, 12),
    at(b.from, b.x0, b.y),
    at(b.to, b.x1, b.y),
    at(b.to + 3, (b.x1 + c.x0) / 2, (b.y + c.y) / 2, 12),
    at(c.from, c.x0, c.y),
    at(c.to, c.x1, c.y),
    at(92, c.x1 + 24, c.y - 4, 14),
    at(100, a.x0, a.y, 10),
  ].join('\n');
}

function wordKeyframes(i: number, w: Word): string {
  return `@keyframes ixw-w${i} {
  0%, ${w.from}% { stroke-dashoffset: 1; opacity: 1; }
  ${w.to}%, 90% { stroke-dashoffset: 0; opacity: 1; }
  97%, 100% { stroke-dashoffset: 0; opacity: 0; }
}`;
}

export const WRITING_CSS = `
.ixw { display: block; width: 100%; max-width: 260px; height: auto; margin: 0 auto; overflow: visible; }
.ixw-card { fill: #fff; stroke: rgba(140,140,140,.35); stroke-width: 1; }
.ixw-avatar { fill: #dce6f1; }
.ixw-title { stroke: #0a66c2; stroke-width: 5; stroke-linecap: round; }
.ixw-sub { stroke: rgba(0,0,0,.18); stroke-width: 3.5; stroke-linecap: round; }
.ixw-ink { fill: none; stroke: rgba(0,0,0,.62); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; }
${WORDS.map((_, i) => `.ixw-w${i} { animation: ixw-w${i} ${CYCLE}s linear infinite; }`).join('\n')}
.ixw-hand { animation: ixw-hand ${CYCLE}s cubic-bezier(.45,.05,.55,.95) infinite; }
.ixw-wiggle { animation: ixw-wiggle .24s ease-in-out infinite alternate; transform-origin: 0 0; }
.ixw-glove { fill: #4338ca; }
.ixw-cuff { fill: #312e81; }
.ixw-pen { stroke: #f59e0b; stroke-width: 5; stroke-linecap: round; }
.ixw-nib { fill: #1b1f23; }
.ixw-spark { fill: #f59e0b; transform-origin: center; transform-box: fill-box; animation: ixw-spark ${CYCLE / 2}s ease-in-out infinite; }
.ixw-spark.s2 { animation-delay: ${CYCLE / 4}s; }
${WORDS.map((w, i) => wordKeyframes(i, w)).join('\n')}
@keyframes ixw-hand {
${handKeyframes()}
}
@keyframes ixw-wiggle { from { transform: translate(0, 1.2px) rotate(-2deg); } to { transform: translate(.6px, -1.6px) rotate(2deg); } }
@keyframes ixw-spark { 0%, 100% { transform: scale(0); opacity: 0; } 40% { transform: scale(1) rotate(20deg); opacity: 1; } 70% { transform: scale(.6) rotate(45deg); opacity: 0; } }
@media (prefers-color-scheme: dark) {
  .ixw-card { fill: #1b1f23; stroke: rgba(255,255,255,.14); }
  .ixw-avatar { fill: rgba(113,183,251,.18); }
  .ixw-title { stroke: #71b7fb; }
  .ixw-sub { stroke: rgba(255,255,255,.18); }
  .ixw-ink { stroke: rgba(255,255,255,.75); }
  .ixw-glove { fill: #6366f1; }
  .ixw-cuff { fill: #4338ca; }
  .ixw-nib { fill: #fff; }
}
@media (prefers-reduced-motion: reduce) {
  .ixw *, .ixw { animation: none !important; }
  .ixw-ink { stroke-dashoffset: 0; }
  .ixw-hand { transform: translate(${LINES[2]!.x1}px, ${LINES[2]!.y}px); }
}
`;

/** Mano stilizzata (guanto indaco, penna ambra): la punta della penna è nell'origine. */
const HAND = `
<g class="ixw-hand"><g class="ixw-wiggle">
  <line class="ixw-pen" x1="2" y1="-3" x2="22" y2="-34"/>
  <path class="ixw-nib" d="M0 0l1.2-5.6 3.6 2.4z"/>
  <path class="ixw-glove" d="M10 -14c-2-4 1-8 5-7l6 1c3-6 9-10 16-8 8 2 12 10 9 18-2 6-8 9-15 9h-8c-5 0-7-4-5-7z"/>
  <path class="ixw-glove" d="M12 -15c-3 1-6-1-6-4s3-4 6-3l7 2z"/>
  <rect class="ixw-cuff" x="36" y="-38" width="16" height="12" rx="4" transform="rotate(32 44 -32)"/>
</g></g>`;

export const WRITING_SVG = `<svg class="ixw" viewBox="0 0 240 150" role="img" aria-hidden="true">
  <rect class="ixw-card" x="8" y="8" width="224" height="134" rx="12"/>
  <circle class="ixw-avatar" cx="34" cy="34" r="11"/>
  <line class="ixw-title" x1="54" y1="29" x2="140" y2="29"/>
  <line class="ixw-sub" x1="54" y1="41" x2="108" y2="41"/>
  ${WORDS.map((w, i) => `<path class="ixw-ink ixw-w${i}" pathLength="1" d="${w.d}"/>`).join('\n  ')}
  <path class="ixw-spark" d="M206 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
  <path class="ixw-spark s2" d="M220 48l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z"/>
  ${HAND}
</svg>`;
