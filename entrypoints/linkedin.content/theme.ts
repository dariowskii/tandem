/**
 * Tema chiaro/scuro di LinkedIn, non del sistema: LinkedIn ha una sua
 * impostazione, quindi `prefers-color-scheme` può dire il contrario di ciò che
 * si vede. Gli stili scritti con `@media (prefers-color-scheme: dark)` vengono
 * riscritti in regole sotto `.li-dark`, classe messa sulla radice dei nostri
 * shadow root quando lo sfondo della pagina è scuro.
 */

const DARK_MEDIA = '@media (prefers-color-scheme: dark)';

/** Riscrive i blocchi dark in regole con prefisso `.li-dark` (sull'antenato o sull'elemento stesso). */
export function themed(css: string): string {
  let out = '';
  let i = 0;
  for (;;) {
    const at = css.indexOf(DARK_MEDIA, i);
    if (at < 0) return out + css.slice(i);
    out += css.slice(i, at);
    const open = css.indexOf('{', at);
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    out += body.replace(/([^{}]+)\{([^{}]*)\}/g, (_m, sel: string, decls: string) => {
      const list = sel
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .flatMap((s) => [`.li-dark ${s}`, `.li-dark:is(${s})`]);
      return `${list.join(', ')} {${decls}}\n`;
    });
    i = j;
  }
}

function luminance(color: string): number | null {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
  if (a === 0) return null;
  return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
}

/** Vero se LinkedIn è in tema scuro (sfondo di body o html scuro). */
export function linkedInIsDark(): boolean {
  for (const el of [document.body, document.documentElement]) {
    if (!el) continue;
    const l = luminance(getComputedStyle(el).backgroundColor);
    if (l !== null) return l < 0.4;
  }
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Chiama `cb` subito e a ogni cambio di tema (controllo leggero ogni 2 s). */
export function watchTheme(cb: (dark: boolean) => void): () => void {
  let last = linkedInIsDark();
  cb(last);
  const check = () => {
    const now = linkedInIsDark();
    if (now !== last) cb((last = now));
  };
  const timer = window.setInterval(check, 2000);
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', check);
  return () => {
    window.clearInterval(timer);
    mq.removeEventListener('change', check);
  };
}
