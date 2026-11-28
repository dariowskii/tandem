import { panelsOpenItem } from '@/lib/panel-presence';
import { settingsItem, type Settings } from '@/lib/settings';

const STYLE_ID = 'tandem-right-rail';
/** Uscita della colonna, poi allargamento di quella centrale. */
const FADE_MS = 220;
const GROW_MS = 420;
const EASE = 'cubic-bezier(.16,1,.3,1)';
/** Il conteggio dei pannelli può oscillare per un attimo (service worker che riparte): si aspetta che si stabilizzi. */
const SETTLE_MS = 250;

/**
 * Le uniche regole che Tandem aggiunge alla pagina di LinkedIn: agiscono solo
 * sugli elementi marcati qui sotto, e solo mentre la colonna è nascosta.
 */
const PAGE_CSS = `
[data-tandem-rail-side] { transition: opacity .28s ease, transform .4s ${EASE}; }
[data-tandem-rail="hiding"] > [data-tandem-rail-side],
[data-tandem-rail="showing"] > [data-tandem-rail-side] { opacity: 0 !important; transform: translateX(16px) !important; pointer-events: none !important; }
[data-tandem-rail="hidden"] > [data-tandem-rail-side] { display: none !important; }
[data-tandem-rail="hidden"] > [data-tandem-rail-main] { grid-column-end: -1 !important; }
@media (prefers-reduced-motion: reduce) { [data-tandem-rail-side] { transition: none !important; } }
`;

interface Rail {
  grid: HTMLElement;
  main: HTMLElement;
  side: HTMLElement;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * Colonna destra del layout: l'aside più a destra in una griglia, con accanto
 * (a sinistra) il contenuto principale. Senza una corrispondenza sicura, niente.
 */
export function findRail(doc: Document = document): Rail | null {
  const marked = doc.querySelector<HTMLElement>('[data-tandem-rail-side]');
  if (marked?.parentElement && marked.isConnected) {
    const main = marked.parentElement.querySelector<HTMLElement>(':scope > [data-tandem-rail-main]');
    if (main) return { grid: marked.parentElement, main, side: marked };
  }
  const vw = doc.defaultView?.innerWidth ?? 0;
  const asides = [...doc.querySelectorAll<HTMLElement>('aside')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && r.left > vw * 0.45)
    .sort((a, b) => b.r.left - a.r.left);
  for (const { el: side, r } of asides) {
    const grid = side.parentElement;
    if (!grid || getComputedStyle(grid).display !== 'grid') continue;
    const main = [...grid.children]
      .filter((c): c is HTMLElement => c instanceof HTMLElement && c !== side && c.tagName !== 'ASIDE')
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r: m }) => m.width > 200 && m.right <= r.left + 1)
      .sort((a, b) => b.r.right - a.r.right)[0]?.el;
    if (main) return { grid, main, side };
  }
  return null;
}

/** Larghezza animata del contenuto principale (da px a px o %), poi tutto torna allo stile di LinkedIn. */
function growMain(main: HTMLElement, from: number, to: string, ms: number): Promise<void> {
  const s = main.style;
  s.setProperty('justify-self', 'start', 'important');
  s.setProperty('transition', 'none', 'important');
  s.setProperty('width', `${from}px`, 'important');
  void main.offsetWidth; // applica la larghezza di partenza prima della transizione
  s.setProperty('transition', `width ${ms}ms ${EASE}`, 'important');
  s.setProperty('width', to, 'important');
  return wait(ms + 30).then(() => {
    s.removeProperty('transition');
    s.removeProperty('width');
    s.removeProperty('justify-self');
  });
}

/**
 * Nasconde (con un'animazione) la colonna destra di LinkedIn per lasciare
 * spazio al feed quando il pannello Tandem è aperto, o sempre, secondo le
 * impostazioni. Non tocca altro: tornando "visibile" la pagina è com'era.
 */
export class RightRail {
  private mode: Settings['rightRail'] = 'show';
  private panels = 0;
  private hidden = false;
  private busy: Promise<void> = Promise.resolve();
  private settle: number | undefined;
  private mo: MutationObserver | null = null;
  private queued = false;
  /** Ultimo tentativo di rimarcare la colonna: sulle pagine senza colonna non si cerca a ogni frame. */
  private lastFix = 0;
  private unwatch: (() => void)[] = [];

  start(): void {
    void Promise.all([settingsItem.getValue(), panelsOpenItem.getValue()]).then(([s, n]) => {
      this.mode = s.rightRail ?? 'show';
      this.panels = n ?? 0;
      // All'apertura della pagina niente animazione: la colonna è già come deve essere.
      this.apply(false);
    });
    this.unwatch.push(
      settingsItem.watch((s) => {
        this.mode = s?.rightRail ?? 'show';
        this.schedule();
      }),
      panelsOpenItem.watch((n) => {
        this.panels = n ?? 0;
        this.schedule();
      }),
    );
    // LinkedIn ridisegna il layout (navigazione interna): se la colonna deve restare nascosta, si rimarca.
    this.mo = new MutationObserver(() => {
      if (!this.hidden || this.queued) return;
      this.queued = true;
      requestAnimationFrame(() => {
        this.queued = false;
        if (!this.hidden || document.querySelector('[data-tandem-rail="hidden"]') || Date.now() - this.lastFix < 500) return;
        this.lastFix = Date.now();
        this.apply(false, true);
      });
    });
    this.mo.observe(document.body, { childList: true, subtree: true });
  }

  stop(): void {
    clearTimeout(this.settle);
    this.mo?.disconnect();
    this.unwatch.forEach((u) => u());
    this.unwatch = [];
    this.reset();
    document.getElementById(STYLE_ID)?.remove();
  }

  private get wanted(): boolean {
    return this.mode === 'hide' || (this.mode === 'panel' && this.panels > 0);
  }

  private schedule(): void {
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => this.apply(true), SETTLE_MS);
  }

  private apply(animate: boolean, force = false): void {
    const want = this.wanted;
    if (want === this.hidden && !force) return;
    this.hidden = want;
    this.busy = this.busy.then(() => (want ? this.hide(animate) : this.show(animate))).catch(() => undefined);
  }

  private ensureStyle(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = PAGE_CSS;
    (document.head ?? document.documentElement).append(style);
  }

  private async hide(animate: boolean): Promise<void> {
    const rail = findRail();
    if (!rail || !this.hidden) return;
    this.ensureStyle();
    const { grid, main, side } = rail;
    side.setAttribute('data-tandem-rail-side', '');
    main.setAttribute('data-tandem-rail-main', '');
    if (!animate || reducedMotion()) {
      grid.dataset.tandemRail = 'hidden';
      return;
    }
    const from = main.getBoundingClientRect().width;
    grid.dataset.tandemRail = 'hiding';
    await wait(FADE_MS);
    if (!this.hidden) return; // ripensamento durante l'uscita: ci pensa show()
    grid.dataset.tandemRail = 'hidden';
    await growMain(main, from, '100%', GROW_MS);
  }

  private async show(animate: boolean): Promise<void> {
    const grid = document.querySelector<HTMLElement>('[data-tandem-rail]');
    const main = grid?.querySelector<HTMLElement>(':scope > [data-tandem-rail-main]');
    if (!grid || !main || this.hidden) {
      if (!this.hidden) this.reset();
      return;
    }
    if (!animate || reducedMotion()) {
      this.reset();
      return;
    }
    const from = main.getBoundingClientRect().width;
    grid.dataset.tandemRail = 'showing';
    const to = main.getBoundingClientRect().width;
    await growMain(main, from, `${to}px`, GROW_MS);
    if (this.hidden) return;
    this.reset(); // la colonna rientra con la sua transizione
  }

  /** Toglie ogni traccia: la pagina torna esattamente come LinkedIn l'ha disegnata. */
  private reset(): void {
    for (const el of document.querySelectorAll<HTMLElement>('[data-tandem-rail]')) delete el.dataset.tandemRail;
    for (const el of document.querySelectorAll('[data-tandem-rail-main]')) el.removeAttribute('data-tandem-rail-main');
    // L'attributo sulla colonna resta un attimo per la transizione di rientro, poi va via.
    const sides = [...document.querySelectorAll('[data-tandem-rail-side]')];
    window.setTimeout(() => {
      if (!this.hidden) for (const el of sides) el.removeAttribute('data-tandem-rail-side');
    }, 450);
  }
}
