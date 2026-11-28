import { t } from '@/lib/i18n';
import type { SelectorHealth } from '@/lib/settings';
import { MARK_SVG } from './badges/styles';
import { linkedInIsDark, themed } from './theme';

/** Chiusa a mano: non riappare per questa scheda finché i post non tornano riconosciuti. */
const DISMISS_KEY = 'tandem:health-bubble-dismissed';

const FONT = `-apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif`;

const CSS = themed(`
:host { all: initial; }
* { box-sizing: border-box; }
.bubble {
  position: fixed; top: 14px; right: 18px; width: 320px; max-width: calc(100vw - 36px); padding: 14px 14px 12px; border-radius: 8px;
  background: #fff; color: rgba(0,0,0,.9); font: 400 14px/1.43 ${FONT};
  box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 8px 24px rgba(0,0,0,.18);
  transform-origin: calc(100% - 26px) 0; animation: drop .45s cubic-bezier(.16,1,.3,1) both;
}
.bubble.out { animation: lift .22s ease forwards; }
/* Freccia (elemento vero: i pseudo-elementi non passano da themed()) verso l'icona dell'estensione nella barra del browser */
.arrow {
  position: absolute; top: -7px; right: 20px; width: 14px; height: 14px; background: #fff; transform: rotate(45deg); border-radius: 2px;
  box-shadow: -1px -1px 0 0 rgba(140,140,140,.25);
}
.ping { position: absolute; top: -16px; right: 18px; width: 18px; height: 18px; border-radius: 50%; pointer-events: none; }
.ping::after { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 2px #915907; animation: ping 1.8s ease-out infinite; }
.head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.mark { width: 24px; height: 24px; flex: none; display: grid; place-items: center; border-radius: 6px; background: #4338ca; }
.mark svg { width: 18px; height: 18px; }
.title { flex: 1; font-weight: 600; font-size: 16px; line-height: 1.25; }
.x { all: unset; cursor: pointer; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; color: rgba(0,0,0,.6); font-size: 14px; }
.x:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.x:focus-visible, .btn:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.text { margin: 0 0 4px; font-size: 13px; color: rgba(0,0,0,.6); }
.meta { margin: 0 0 12px; font-size: 11px; color: rgba(0,0,0,.6); }
.actions { display: flex; justify-content: flex-end; gap: 8px; }
.btn {
  all: unset; cursor: pointer; font-weight: 600; font-size: 14px; line-height: 20px; padding: 5px 16px; border-radius: 999px;
  color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease, transform .1s ease;
}
.btn:hover { background: rgba(112,181,249,.1); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.btn:active { transform: scale(.96); }
.btn.primary { background: #0a66c2; color: #fff; box-shadow: none; }
.btn.primary:hover { background: #004182; color: #fff; }
@media (prefers-color-scheme: dark) {
  .bubble { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 8px 24px rgba(0,0,0,.6); }
  .arrow { background: #1b1f23; box-shadow: -1px -1px 0 0 rgba(255,255,255,.12); }
  .text, .meta, .x { color: rgba(255,255,255,.6); }
  .x:hover { background: rgba(255,255,255,.08); color: #fff; }
  .btn { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .btn:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.1); }
  .btn.primary { background: #71b7fb; color: #000; }
  .btn.primary:hover { background: #a8d4ff; color: #000; }
}
@keyframes drop { from { opacity: 0; transform: translateY(-10px) scale(.94); } to { opacity: 1; transform: none; } }
@keyframes lift { to { opacity: 0; transform: translateY(-8px) scale(.96); } }
@keyframes ping { 0% { transform: scale(.6); opacity: 1; } 80%, 100% { transform: scale(1.8); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`);

const dismissed = () => {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
};

const setDismissed = (on: boolean) => {
  try {
    if (on) sessionStorage.setItem(DISMISS_KEY, '1');
    else sessionStorage.removeItem(DISMISS_KEY);
  } catch {
    /* sessionStorage non disponibile: la bubble riappare */
  }
};

/**
 * Invito a ricalibrare quando Tandem non riconosce più i post: una bubble in
 * stile LinkedIn in alto a destra, con la freccia verso l'icona dell'estensione
 * (che intanto mostra «!»), e il pulsante che apre il selettore delle card.
 */
export class HealthBubble {
  private host: HTMLElement | null = null;
  private box: HTMLElement | null = null;

  constructor(private onSelect: () => boolean) {}

  update(health: SelectorHealth | null | undefined): void {
    if (health?.state === 'ok') setDismissed(false);
    if (health?.state === 'broken' && !dismissed()) this.show(health);
    else this.hide();
  }

  private show(health: SelectorHealth): void {
    if (this.host) return;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed!important;top:0!important;right:0!important;width:0!important;height:0!important;z-index:2147483000!important;margin:0!important;padding:0!important;border:0!important;';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = document.createElement('div');
    box.className = linkedInIsDark() ? 'bubble li-dark' : 'bubble';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-labelledby', 'tandem-health-title');

    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    const ping = document.createElement('span');
    ping.className = 'ping';
    const head = document.createElement('div');
    head.className = 'head';
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.innerHTML = MARK_SVG; // costante nostra
    const title = document.createElement('span');
    title.className = 'title';
    title.id = 'tandem-health-title';
    title.textContent = t('content.health.title');
    const close = document.createElement('button');
    close.className = 'x';
    close.textContent = '✕';
    close.setAttribute('aria-label', t('content.health.close'));
    close.addEventListener('click', () => this.dismiss());
    head.append(mark, title, close);

    const text = document.createElement('p');
    text.className = 'text';
    text.textContent = t('content.health.text');
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = health.candidates
      ? t('content.health.metaCards', { count: health.candidates })
      : t('content.health.metaNone');

    const actions = document.createElement('div');
    actions.className = 'actions';
    const later = document.createElement('button');
    later.className = 'btn';
    later.textContent = t('content.health.later');
    later.addEventListener('click', () => this.dismiss());
    const select = document.createElement('button');
    select.className = 'btn primary';
    select.textContent = t('content.health.select');
    select.addEventListener('click', () => {
      if (this.onSelect()) this.hide();
    });
    actions.append(later, select);

    box.append(arrow, ping, head, text, meta, actions);
    root.append(style, box);
    // I click nella bubble non devono arrivare a LinkedIn.
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) host.addEventListener(type, (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.dismiss();
    });
    document.documentElement.append(host);
    this.host = host;
    this.box = box;
  }

  private dismiss(): void {
    setDismissed(true);
    this.hide();
  }

  hide(): void {
    const host = this.host;
    const box = this.box;
    if (!host || !box) return;
    this.host = this.box = null;
    box.classList.add('out');
    window.setTimeout(() => host.remove(), 220);
  }
}
