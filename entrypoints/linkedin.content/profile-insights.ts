import { storage } from 'wxt/utils/storage';
import { getLocale, t } from '@/lib/i18n';
import { ACTIVITY_DAYS, REACTION_COLORS, type ProfileInsights } from '@/lib/insights';
import { sendToBackground } from '@/lib/messaging';
import { TONE_AXES } from '@/lib/memory/profile';
import { linkedinProfilesItem, type LinkedInProfileData } from '@/lib/linkedin-profile';
import { dbVersionItem } from '@/lib/settings';
import { ProfileSync, type SyncProgress } from './profile-sync';
import { MARK_SVG } from './badges/styles';
import { linkedInIsDark, themed, watchTheme } from './theme';

/** Sezione richiusa dall'utente: resta richiusa anche nelle visite successive. */
const collapsedItem = storage.defineItem<boolean>('local:profileInsightsCollapsed', { fallback: false });

const SVG_NS = 'http://www.w3.org/2000/svg';
const FONT = `-apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif`;
const EYE_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3C4.4 3 1.7 5.6 1 8c.7 2.4 3.4 5 7 5s6.3-2.6 7-5c-.7-2.4-3.4-5-7-5zm0 8.2A3.2 3.2 0 1 1 8 4.8a3.2 3.2 0 0 1 0 6.4zm0-1.7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" fill="currentColor"/></svg>`;
const BULB_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2zm-2 18h4v1a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-1z" fill="currentColor"/></svg>`;
const CHEVRON_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CSS = themed(`
:host { all: initial; display: block; }
* { box-sizing: border-box; }
.ix {
  margin: 4px 0 0; padding: 12px 14px 14px; border-radius: 8px; background: #fff; color: rgba(0,0,0,.9);
  font: 400 14px/1.43 ${FONT}; box-shadow: inset 0 0 0 1px rgba(140,140,140,.3);
}
.head { display: flex; align-items: flex-start; gap: 10px; }
.mark { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 8px; background: #eef0fb; }
.mark svg { width: 20px; height: 20px; }
.titles { flex: 1; min-width: 0; }
.title { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.25; }
.sub { margin: 2px 0 0; font-size: 13px; color: rgba(0,0,0,.6); }
.private { display: inline-flex; align-items: center; gap: 4px; flex: none; margin-top: 3px; font-size: 12px; color: rgba(0,0,0,.6); white-space: nowrap; }
.private svg { width: 14px; height: 14px; }
.toggle {
  all: unset; cursor: pointer; flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; color: rgba(0,0,0,.6);
  transition: background .15s ease, transform .25s ease;
}
.toggle svg { width: 16px; height: 16px; transition: transform .25s ease; }
.toggle:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.toggle:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.collapsed .toggle svg { transform: rotate(-90deg); }
.collapsed .body { display: none; }

.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 12px 0 10px; }
.metric { display: flex; flex-direction: column; padding: 8px 10px; border-radius: 8px; background: #f4f2ee; min-width: 0; }
.metric b { font-size: 20px; line-height: 1.2; font-weight: 600; font-variant-numeric: tabular-nums; }
.metric span { font-size: 12px; color: rgba(0,0,0,.6); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px; }
.card { margin: 0; padding: 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px rgba(140,140,140,.25); min-width: 0; display: flex; flex-direction: column; }
.card h3 { margin: 0 0 8px; font-size: 12px; font-weight: 600; color: rgba(0,0,0,.75); }
.empty { margin: auto 0; font-size: 12px; color: rgba(0,0,0,.6); }

.bars { display: block; width: 100%; height: 64px; overflow: visible; }
.bars rect { fill: #0a66c2; transform-box: fill-box; transform-origin: 50% 100%; }
.bars rect.zero { fill: rgba(0,0,0,.12); }
.bars rect.today { fill: #4338ca; }
.axis { display: flex; justify-content: space-between; margin-top: 4px; font-size: 11px; color: rgba(0,0,0,.6); }

.stack { display: flex; height: 10px; gap: 2px; border-radius: 999px; overflow: hidden; }
.stack i { display: block; height: 100%; }
.legend { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 3px; font-size: 12px; }
.legend li { display: flex; align-items: center; gap: 6px; min-width: 0; }
.legend .sw { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.legend .lb { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgba(0,0,0,.75); }
.legend .pc { font-variant-numeric: tabular-nums; color: rgba(0,0,0,.6); }

.topics { display: flex; flex-wrap: wrap; gap: 4px; }
.topic { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; height: 24px; padding: 0 9px; border-radius: 999px; font-size: 12px; font-weight: 600; color: rgba(0,0,0,.75); background: #f4f2ee; }
.topic .lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.topic .up { color: #01754f; }
.topic .down { color: #b24020; }

.radar { display: block; width: 100%; max-width: 190px; height: auto; margin: -2px auto 0; }
.radar .grid { fill: none; stroke: rgba(0,0,0,.1); }
.radar .shape { fill: rgba(10,102,194,.15); stroke: #0a66c2; stroke-width: 2; stroke-linejoin: round; transform-box: view-box; }
.radar text { font: 600 9px ${FONT}; fill: rgba(0,0,0,.6); }

.tip { display: flex; gap: 10px; align-items: flex-start; margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: #fcf0d8; color: #5d3b09; }
.tip svg { width: 18px; height: 18px; flex: none; margin-top: 1px; color: #915907; }
.tip b { display: block; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: #915907; }
.tip p { margin: 1px 0 0; font-size: 14px; line-height: 1.4; }

/* Azioni in fondo: sintesi AI, profilo importato, CV */
.foot { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; margin-top: 10px; }
.act { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 8px; box-shadow: inset 0 0 0 1px rgba(140,140,140,.25); min-width: 0; }
.act h3 { margin: 0; font-size: 12px; font-weight: 600; color: rgba(0,0,0,.75); }
.act .st { margin: -6px 0 0; font-size: 12px; color: rgba(0,0,0,.6); }
.act .err { margin: 0; font-size: 12px; color: #b24020; }
.act .row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; }
.btn {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 999px;
  font: 600 13px/1 ${FONT}; color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease, color .15s ease;
}
.btn svg { width: 14px; height: 14px; }
.btn:hover { background: rgba(112,181,249,.12); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.btn:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.btn.primary { color: #fff; background: #0a66c2; box-shadow: none; }
.btn.primary:hover { background: #004182; color: #fff; }
.btn[aria-disabled="true"] { opacity: .45; cursor: default; pointer-events: none; }
.btn.busy svg { animation: spin .9s linear infinite; }
.bar { height: 4px; border-radius: 999px; background: rgba(0,0,0,.08); overflow: hidden; }
.bar i { display: block; height: 100%; background: #0a66c2; border-radius: inherit; transition: width .4s cubic-bezier(.16,1,.3,1); }
@keyframes spin { to { transform: rotate(360deg); } }

/* Animazioni d'ingresso: partono quando la sezione entra in vista (classe .play). */
.anim .bars rect { transform: scaleY(0); }
.anim .stack { clip-path: inset(0 100% 0 0 round 999px); }
.anim .topic, .anim .legend li { opacity: 0; transform: translateY(4px); }
.anim .radar .shape { transform: scale(0); }
.anim .tip { opacity: 0; transform: translateY(6px); }
.play .bars rect { transform: none; transition: transform .6s cubic-bezier(.34,1.3,.64,1) calc(var(--i) * 35ms); }
.play .stack { clip-path: inset(0 0 0 0 round 999px); transition: clip-path .9s cubic-bezier(.16,1,.3,1) .15s; }
.play .topic, .play .legend li { opacity: 1; transform: none; transition: opacity .35s ease calc(.25s + var(--i) * 60ms), transform .45s cubic-bezier(.16,1,.3,1) calc(.25s + var(--i) * 60ms); }
.play .radar .shape { transform: none; transition: transform .8s cubic-bezier(.34,1.4,.64,1) .2s; }
.play .tip { opacity: 1; transform: none; transition: opacity .4s ease .55s, transform .5s cubic-bezier(.16,1,.3,1) .55s; }

@media (max-width: 640px) { .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } .private span { display: none; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
@media (prefers-color-scheme: dark) {
  .ix { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: inset 0 0 0 1px rgba(255,255,255,.15); }
  .mark { background: rgba(255,255,255,.92); }
  .sub, .private, .empty, .axis, .legend .pc, .metric span, .radar text { color: rgba(255,255,255,.6); }
  .radar text { fill: rgba(255,255,255,.6); }
  .toggle { color: rgba(255,255,255,.6); }
  .toggle:hover { background: rgba(255,255,255,.08); color: #fff; }
  .metric, .topic { background: rgba(255,255,255,.06); }
  .card { box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }
  .card h3, .legend .lb, .topic { color: rgba(255,255,255,.8); }
  .bars rect { fill: #71b7fb; }
  .bars rect.zero { fill: rgba(255,255,255,.14); }
  .bars rect.today { fill: #a5b4fc; }
  .topic .up { color: #7fc15e; }
  .topic .down { color: #f5987e; }
  .radar .grid { stroke: rgba(255,255,255,.14); }
  .radar .shape { fill: rgba(113,183,251,.2); stroke: #71b7fb; }
  .tip { background: rgba(231,163,62,.12); color: #f3d8a3; }
  .act { box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }
  .act h3 { color: rgba(255,255,255,.8); }
  .act .st { color: rgba(255,255,255,.6); }
  .act .err { color: #f5987e; }
  .btn { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .btn:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.1); }
  .btn.primary { color: #000; background: #71b7fb; }
  .btn.primary:hover { background: #a8d4ff; color: #000; }
  .bar { background: rgba(255,255,255,.12); }
  .bar i { background: #71b7fb; }
  .tip svg, .tip b { color: #e7a33e; }
}
`);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

const REFRESH_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const IMPORT_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 12.5h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CV_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.5h5.5L13 5v9.5H4zM9.5 1.5V5H13M6 8h5M6 10.5h5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

function ago(at: number): string {
  const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
  const min = Math.round((at - Date.now()) / 60_000);
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return rtf.format(h, 'hour');
  return rtf.format(Math.round(h / 24), 'day');
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n: number) => new Intl.NumberFormat(getLocale()).format(n);
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Il proprio profilo: la matita "modifica presentazione" punta allo stesso profilo dell'URL. */
export function isOwnProfile(doc: Document = document, path = location.pathname): boolean {
  const slug = /^\/in\/([^/]+)\/?$/.exec(path)?.[1];
  if (!slug) return false;
  const edit = doc.querySelector<HTMLAnchorElement>('main a[href*="/edit/intro"]');
  const m = edit && /\/in\/([^/]+)\/edit\/intro/.exec(edit.getAttribute('href') ?? '');
  if (!m) return false;
  const norm = (s: string) => decodeURIComponent(s).toLowerCase();
  return slug === 'me' || norm(m[1]!) === norm(slug);
}

/**
 * Punto d'inserimento: dopo il blocco con follower e collegamenti, prima
 * della riga dei pulsanti ("Disponibile per", "Aggiungi sezione"…). Senza
 * una corrispondenza sicura non si inserisce niente.
 */
export function findAnchor(doc: Document = document): Element | null {
  const edit = doc.querySelector('main a[href*="/edit/intro"]');
  const section = edit?.closest('section');
  if (!section) return null;
  const stat = [...section.querySelectorAll('a[href*="/mynetwork/"], a[href*="/followers"]')].find((a) => a.getClientRects().length > 0);
  let node: Element | null = stat ?? null;
  for (let depth = 0; node && node !== section && depth < 6; depth++) {
    const next = node.nextElementSibling;
    if (next && !next.contains(stat!) && next.querySelectorAll('button').length >= 2) return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * Sezione Tandem nella pagina del proprio profilo LinkedIn: statistiche,
 * grafici animati e un consiglio rapido, visibili solo all'utente (vivono
 * nel browser, non su LinkedIn). Solo dati locali: nessuna chiamata al modello.
 */
export class ProfileInsightsSection {
  private host: HTMLElement | null = null;
  private box: HTMLElement | null = null;
  private data: ProfileInsights | null = null;
  private mo: MutationObserver | null = null;
  private io: IntersectionObserver | null = null;
  private unwatch: (() => void)[] = [];
  private stopped = false;
  private remounts = 0;
  private queued = false;
  private played = false;
  /** Stato delle azioni (sopravvive ai ridisegni della sezione). */
  private synth: { busy: boolean; error?: string } = { busy: false };
  private sync = new ProfileSync();
  private syncError: string | undefined;
  private linkedin: LinkedInProfileData | null = null;
  private foot: HTMLElement | null = null;

  start(): void {
    this.stopped = false;
    void this.load();
    // Il DOM del profilo arriva dopo l'URL (SPA) e LinkedIn può ridisegnare l'intestazione: si (ri)monta quando serve.
    this.mo = new MutationObserver(() => this.queueEnsure());
    this.mo.observe(document.body, { childList: true, subtree: true });
    this.unwatch.push(dbVersionItem.watch(() => void this.load()));
    const readLinkedIn = (all: Record<string, LinkedInProfileData> | null) => {
      this.linkedin = Object.values(all ?? {}).sort((a, b) => b.syncedAt - a.syncedAt)[0] ?? null;
      this.renderFoot();
    };
    void linkedinProfilesItem.getValue().then(readLinkedIn);
    this.unwatch.push(linkedinProfilesItem.watch(readLinkedIn));
    this.unwatch.push(watchTheme((dark) => this.box?.classList.toggle('li-dark', dark)));
  }

  stop(): void {
    this.stopped = true;
    this.sync.cancel();
    this.mo?.disconnect();
    this.mo = null;
    this.io?.disconnect();
    this.io = null;
    this.unwatch.forEach((u) => u());
    this.unwatch = [];
    this.host?.remove();
    this.host = this.box = null;
  }

  private async load(): Promise<void> {
    try {
      this.data = ((await sendToBackground({ type: 'insights:get' })) as ProfileInsights | null) ?? null;
    } catch {
      return; // estensione ricaricata
    }
    if (this.stopped || !this.data) return;
    if (this.box) this.render(this.box, this.data, (await collapsedItem.getValue()) ?? false);
    this.ensure();
  }

  private queueEnsure(): void {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      this.ensure();
    });
  }

  private ensure(): void {
    if (this.stopped || !this.data) return;
    const own = isOwnProfile();
    if (this.host?.isConnected) {
      // Navigazione verso il profilo di qualcun altro con lo stesso DOM: la sezione va via.
      if (!own) this.host.remove();
      return;
    }
    if (!own) return;
    const anchor = findAnchor();
    if (!anchor) return;
    // LinkedIn che rimuove di continuo la sezione: dopo qualche tentativo ci si ferma.
    if (this.host && ++this.remounts > 20) return;
    void this.mount(anchor);
  }

  private async mount(anchor: Element): Promise<void> {
    const data = this.data!;
    const collapsed = (await collapsedItem.getValue()) ?? false;
    if (this.stopped || (this.host?.isConnected ?? false)) return;
    const host = el('div');
    host.setAttribute('data-tandem', 'profile-insights');
    const root = host.attachShadow({ mode: 'closed' });
    const style = el('style');
    style.textContent = CSS;
    const box = el('section', linkedInIsDark() ? 'ix li-dark' : 'ix');
    box.setAttribute('aria-label', t('content.insights.aria'));
    root.append(style, box);
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) host.addEventListener(type, (e) => e.stopPropagation());
    this.render(box, data, collapsed);
    anchor.after(host);
    this.host = host;
    this.box = box;
    this.observeEntry(box);
  }

  /** Animazioni (e conteggi) all'ingresso in vista; una sola volta per visita. */
  private observeEntry(box: HTMLElement): void {
    this.io?.disconnect();
    if (this.played || reducedMotion()) {
      box.classList.remove('anim');
      this.finishCounts(box);
      return;
    }
    this.io = new IntersectionObserver(
      (list) => {
        if (!list.some((e) => e.isIntersecting)) return;
        this.io?.disconnect();
        this.played = true;
        requestAnimationFrame(() => box.classList.add('play'));
        this.countUp(box);
      },
      { threshold: 0.25 },
    );
    this.io.observe(box);
  }

  private countUp(box: HTMLElement): void {
    const nums = [...box.querySelectorAll<HTMLElement>('[data-to]')];
    const t0 = performance.now();
    const DURATION = 900;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / DURATION);
      const e = 1 - Math.pow(1 - k, 3);
      for (const n of nums) n.textContent = this.formatNum(n, Number(n.dataset.to) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private finishCounts(box: HTMLElement): void {
    for (const n of box.querySelectorAll<HTMLElement>('[data-to]')) n.textContent = this.formatNum(n, Number(n.dataset.to));
  }

  private formatNum(n: HTMLElement, v: number): string {
    return n.dataset.kind === 'pct' ? `${Math.round(v)}%` : fmt(Math.round(v));
  }

  private render(box: HTMLElement, d: ProfileInsights, collapsed: boolean): void {
    box.replaceChildren();
    box.classList.toggle('collapsed', collapsed);
    if (!this.played && !reducedMotion()) box.classList.add('anim');

    // Intestazione
    const head = el('div', 'head');
    const mark = el('span', 'mark');
    mark.innerHTML = MARK_SVG; // costante nostra
    const titles = el('div', 'titles');
    titles.append(el('h2', 'title', t('content.insights.title')), el('p', 'sub', d.headline ? `${d.headline}. ${d.summary}` : d.summary));
    const priv = el('span', 'private');
    priv.innerHTML = EYE_SVG; // costante nostra
    priv.append(el('span', undefined, t('content.insights.private')));
    priv.title = t('content.insights.privateTitle');
    const toggle = el('button', 'toggle');
    toggle.type = 'button';
    toggle.innerHTML = CHEVRON_SVG; // costante nostra
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', t(collapsed ? 'content.insights.expand' : 'content.insights.collapse'));
    toggle.addEventListener('click', () => {
      const next = !box.classList.contains('collapsed');
      box.classList.toggle('collapsed', next);
      toggle.setAttribute('aria-expanded', String(!next));
      toggle.setAttribute('aria-label', t(next ? 'content.insights.expand' : 'content.insights.collapse'));
      void collapsedItem.setValue(next);
    });
    head.append(mark, titles, priv, toggle);

    const body = el('div', 'body');
    if (d.total > 0) body.append(this.metrics(d), this.charts(d));
    // Azioni nel corpo (si richiudono con la sezione); il consiglio resta visibile anche a sezione chiusa.
    this.foot = el('div', 'foot');
    body.append(this.foot);
    this.renderFoot();
    box.append(head, body, this.tip(d));
    if (this.played || reducedMotion()) {
      box.classList.remove('anim');
      this.finishCounts(box);
    }
  }

  private metrics(d: ProfileInsights): HTMLElement {
    const wrap = el('div', 'metrics');
    const items: [number | null, string, 'n' | 'pct'][] = [
      [d.comments + d.reposts, t('content.insights.metric.comments'), 'n'],
      [d.reactions, t('content.insights.metric.reactions'), 'n'],
      [d.acceptance != null ? Math.round(d.acceptance * 100) : null, t('content.insights.metric.acceptance'), 'pct'],
      [d.questionRate != null ? Math.round(d.questionRate * 100) : null, t('content.insights.metric.questions'), 'pct'],
    ];
    for (const [value, label, kind] of items) {
      const m = el('div', 'metric');
      const b = el('b', undefined, value == null ? '–' : kind === 'pct' ? '0%' : '0');
      if (value != null) {
        b.dataset.to = String(value);
        b.dataset.kind = kind;
      }
      m.append(b, el('span', undefined, label));
      m.title = label;
      wrap.append(m);
    }
    return wrap;
  }

  private charts(d: ProfileInsights): HTMLElement {
    const wrap = el('div', 'charts');
    wrap.append(this.activityCard(d.activity), this.reactionsCard(d.reactionMix), this.topicsCard(d.topics));
    if (d.tone) wrap.append(this.toneCard(d.tone));
    return wrap;
  }

  private card(title: string): HTMLElement {
    const c = el('figure', 'card');
    c.append(el('h3', undefined, title));
    return c;
  }

  private activityCard(activity: number[]): HTMLElement {
    const c = this.card(t('content.insights.activity.title'));
    const total = activity.reduce((a, b) => a + b, 0);
    if (!total) {
      c.append(el('p', 'empty', t('content.insights.activity.empty')));
      return c;
    }
    const max = Math.max(...activity);
    const W = 140;
    const H = 64;
    const gap = 2;
    const bw = (W - gap * (activity.length - 1)) / activity.length;
    const svg = svgEl('svg', { class: 'bars', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': t('content.insights.activity.aria', { count: total }) });
    const day = new Intl.DateTimeFormat(getLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
    activity.forEach((v, i) => {
      const h = v ? Math.max(4, (v / max) * H) : 2;
      const r = svgEl('rect', { x: i * (bw + gap), y: H - h, width: bw, height: h, rx: Math.min(2, bw / 2) });
      r.setAttribute('class', i === activity.length - 1 ? 'today' : v ? '' : 'zero');
      r.style.setProperty('--i', String(i));
      const when = new Date(Date.now() - (activity.length - 1 - i) * 86_400_000);
      const tip = svgEl('title', {});
      tip.textContent = `${day.format(when)}: ${t('content.insights.activity.day', { count: v })}`;
      r.append(tip);
      svg.append(r);
    });
    const axis = el('div', 'axis');
    axis.append(el('span', undefined, t('content.insights.activity.from', { days: ACTIVITY_DAYS })), el('span', undefined, t('content.insights.activity.today')));
    c.append(svg, axis);
    return c;
  }

  private reactionsCard(mix: ProfileInsights['reactionMix']): HTMLElement {
    const c = this.card(t('content.insights.reactions.title'));
    const total = mix.reduce((a, r) => a + r.count, 0);
    if (!total) {
      c.append(el('p', 'empty', t('content.insights.reactions.empty')));
      return c;
    }
    const sorted = [...mix].sort((a, b) => b.count - a.count);
    const stack = el('div', 'stack');
    stack.setAttribute('role', 'img');
    stack.setAttribute('aria-label', sorted.map((r) => `${t(`common.reaction.${r.reaction}`)} ${pct(r.count / total)}`).join(', '));
    const legend = el('ul', 'legend');
    sorted.forEach((r, i) => {
      const seg = el('i');
      seg.style.background = REACTION_COLORS[r.reaction];
      seg.style.flex = `${r.count} 0 0`;
      stack.append(seg);
      if (i < 4) {
        const li = el('li');
        li.style.setProperty('--i', String(i));
        const sw = el('span', 'sw');
        sw.style.background = REACTION_COLORS[r.reaction];
        li.append(sw, el('span', 'lb', t(`common.reaction.${r.reaction}`)), el('span', 'pc', pct(r.count / total)));
        legend.append(li);
      }
    });
    c.append(stack, legend);
    return c;
  }

  private topicsCard(topics: ProfileInsights['topics']): HTMLElement {
    const c = this.card(t('content.insights.topics.title'));
    if (!topics.length) {
      c.append(el('p', 'empty', t('content.insights.topics.empty')));
      return c;
    }
    const list = el('div', 'topics');
    topics.forEach((x, i) => {
      const chip = el('span', 'topic');
      chip.style.setProperty('--i', String(i));
      chip.append(el('span', 'lbl', x.label));
      if (x.trend !== 'flat') {
        const arrow = el('span', x.trend, x.trend === 'up' ? '↑' : '↓');
        arrow.title = t(x.trend === 'up' ? 'content.insights.topics.up' : 'content.insights.topics.down');
        chip.append(arrow);
      }
      list.append(chip);
    });
    c.append(list);
    return c;
  }

  private toneCard(tone: NonNullable<ProfileInsights['tone']>): HTMLElement {
    const c = this.card(t('content.insights.tone.title'));
    const S = 120;
    const C = S / 2;
    const R = 38;
    const pt = (i: number, r: number) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / TONE_AXES.length;
      return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
    };
    const svg = svgEl('svg', {
      class: 'radar',
      // Margine laterale per le etichette degli assi.
      viewBox: `-26 4 ${S + 52} ${S - 8}`,
      role: 'img',
      'aria-label': TONE_AXES.map((k) => `${t(`profile.axis.${k}`)} ${pct(tone[k])}`).join(', '),
    });
    for (const f of [0.5, 1]) svg.append(svgEl('polygon', { class: 'grid', points: TONE_AXES.map((_, i) => pt(i, R * f).join(',')).join(' ') }));
    const shape = svgEl('polygon', { class: 'shape', points: TONE_AXES.map((k, i) => pt(i, R * Math.max(0.08, tone[k])).join(',')).join(' ') });
    shape.style.transformOrigin = `${C}px ${C}px`;
    svg.append(shape);
    TONE_AXES.forEach((k, i) => {
      const [x, y] = pt(i, R + 12);
      const anchor = Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end';
      const label = svgEl('text', { x: x + (anchor === 'start' ? -4 : anchor === 'end' ? 4 : 0), y: y + 3, 'text-anchor': anchor });
      label.textContent = t(`profile.axis.${k}`);
      svg.append(label);
    });
    c.append(svg);
    return c;
  }

  private button(label: string, icon: string, opts: { primary?: boolean; busy?: boolean; disabled?: boolean; onClick: () => void }): HTMLElement {
    const b = el('button', `btn${opts.primary ? ' primary' : ''}${opts.busy ? ' busy' : ''}`);
    b.type = 'button';
    b.innerHTML = icon; // costante nostra
    b.append(el('span', undefined, label));
    if (opts.disabled || opts.busy) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', () => {
      if (!opts.disabled && !opts.busy) opts.onClick();
    });
    return b;
  }

  /** Azioni in fondo alla sezione: aggiornare la sintesi AI, importare il profilo, generare il CV. */
  private renderFoot(): void {
    const foot = this.foot;
    if (!foot) return;
    const d = this.data;

    const synth = el('div', 'act');
    synth.append(
      el('h3', undefined, t('content.insights.synth.title')),
      el('p', 'st', d?.snapshotAt ? t('content.insights.synth.updated', { when: ago(d.snapshotAt) }) : t('content.insights.synth.never')),
    );
    if (this.synth.error) synth.append(el('p', 'err', this.synth.error));
    const sRow = el('div', 'row');
    sRow.append(
      this.button(this.synth.busy ? t('content.insights.synth.busy') : t('content.insights.synth.update'), REFRESH_SVG, {
        busy: this.synth.busy,
        onClick: () => void this.runSynthesis(),
      }),
    );
    synth.append(sRow);

    const li = el('div', 'act');
    const p = this.linkedin;
    const progress = this.sync.progress;
    li.append(
      el('h3', undefined, t('content.insights.sync.title')),
      el(
        'p',
        'st',
        progress
          ? progress.slug
            ? t('content.insights.sync.reading', { section: t(`content.insights.sync.slug.${progress.slug}`), done: progress.done + 1, total: progress.total })
            : t('content.insights.sync.saving')
          : p
            ? t('content.insights.sync.done', { when: ago(p.syncedAt), count: Object.keys(p.sections).length })
            : t('content.insights.sync.never'),
      ),
    );
    if (progress) {
      const bar = el('div', 'bar');
      const fill = el('i');
      fill.style.width = `${Math.round(((progress.done + (progress.slug ? 0.5 : 1)) / Math.max(1, progress.total)) * 100)}%`;
      bar.append(fill);
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(progress.total));
      bar.setAttribute('aria-valuenow', String(progress.done));
      li.append(bar);
    }
    if (this.syncError) li.append(el('p', 'err', this.syncError));
    const lRow = el('div', 'row');
    lRow.append(
      this.button(progress ? t('content.insights.sync.busy') : p ? t('content.insights.sync.again') : t('content.insights.sync.import'), progress ? REFRESH_SVG : IMPORT_SVG, {
        busy: !!progress,
        onClick: () => void this.runSync(),
      }),
      this.button(t('content.insights.cv.generate'), CV_SVG, {
        primary: true,
        disabled: !p || !!progress,
        onClick: () => void sendToBackground({ type: 'cv:open' }).catch(() => undefined),
      }),
    );
    li.append(lRow);
    foot.replaceChildren(synth, li);
  }

  private async runSynthesis(): Promise<void> {
    this.synth = { busy: true };
    this.renderFoot();
    try {
      const res = (await sendToBackground({ type: 'profile:synthesize', force: true })) as { ok: boolean; error?: string } | undefined;
      if (!res?.ok) throw new Error(res?.error ?? t('content.insights.synth.noResponse'));
      this.synth = { busy: false };
      await this.load(); // nuova sintesi: titolo, frase, radar e consiglio
    } catch (err) {
      this.synth = { busy: false, error: err instanceof Error ? err.message : String(err) };
    }
    this.renderFoot();
  }

  private async runSync(): Promise<void> {
    this.syncError = undefined;
    try {
      await this.sync.run(() => this.renderFoot());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== 'cancelled') this.syncError = msg === 'not-own-profile' ? t('content.insights.sync.notOwn') : msg;
    }
    this.renderFoot();
  }

  private tip(d: ProfileInsights): HTMLElement {
    const box = el('div', 'tip');
    box.innerHTML = BULB_SVG; // costante nostra
    const text = el('div');
    text.append(el('b', undefined, t('content.insights.tipLabel')), el('p', undefined, t(`content.insights.tip.${d.tip.key}`, d.tip.params)));
    box.append(text);
    return box;
  }
}
