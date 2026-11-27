import { t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import { imageSearchUrl, postIdeasItem, type PostIdea } from '@/lib/post-ideas-store';
import { linkedInIsDark, themed } from './theme';
import { WRITING_CSS, WRITING_SVG } from '@/lib/writing-animation';

/** Pulsante di pubblicazione del box «Crea post» (IT/EN): serve a riconoscerlo, non è un testo nostro. */
const PUBLISH_RE = /^(pubblica|post|publish)$/i;

const CSS = themed(
  WRITING_CSS +
    `
:host { all: initial; }
* { box-sizing: border-box; }
.root { position: fixed; inset: 0; pointer-events: none; font: 400 14px/1.43 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; color: rgba(0,0,0,.9); }
.trigger {
  position: absolute; pointer-events: auto; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 14px 0 10px;
  border: 0; border-radius: 999px; cursor: pointer; font: 600 14px/1 inherit; font-family: inherit; white-space: nowrap;
  background: transparent; color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease;
  animation: fadein .2s ease both;
}
.trigger:hover, .trigger[aria-expanded="true"] { background: rgba(112,181,249,.12); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.trigger:focus-visible, .btn:focus-visible, .link:focus-visible, input:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.trigger svg { width: 16px; height: 16px; }
.panel {
  position: absolute; pointer-events: auto; width: min(460px, calc(100vw - 32px)); max-height: min(70vh, 640px); overflow: auto; overscroll-behavior: contain;
  padding: 16px; border-radius: 8px; background: #fff; box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 8px 24px rgba(0,0,0,.2);
  animation: pop .22s cubic-bezier(.16,1,.3,1) both;
}
.head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.head h2 { margin: 0; font-size: 16px; font-weight: 600; flex: 1; }
.x { all: unset; cursor: pointer; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; color: rgba(0,0,0,.6); }
.x:hover { background: rgba(0,0,0,.08); }
.sub { margin: 0 0 12px; font-size: 13px; color: rgba(0,0,0,.6); }
.row { display: flex; gap: 8px; }
input { flex: 1; min-width: 0; height: 32px; padding: 0 12px; border-radius: 4px; border: 1px solid rgba(0,0,0,.6); font: inherit; font-size: 14px; background: transparent; color: inherit; }
.btn { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 16px; border-radius: 999px; font-weight: 600; font-size: 14px; color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease; }
.btn:hover { background: rgba(112,181,249,.12); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.btn.primary { background: #0a66c2; color: #fff; box-shadow: none; }
.btn.primary:hover { background: #004182; color: #fff; }
.btn[disabled] { opacity: .5; cursor: progress; }
.load { display: flex; align-items: center; gap: 10px; padding: 18px 2px; font-size: 13px; color: rgba(0,0,0,.6); }
.spin { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #b6cee8; border-top-color: #0a66c2; animation: spin .8s linear infinite; flex: none; }
.err { margin: 12px 0 0; font-size: 13px; color: #cc1016; }
.ideas {
  display: flex; gap: 12px; margin-top: 14px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scroll-behavior: smooth;
  scrollbar-width: none; align-items: flex-start;
}
.ideas::-webkit-scrollbar { display: none; }
.ideas { cursor: grab; }
.ideas.dragging { cursor: grabbing; scroll-snap-type: none; scroll-behavior: auto; user-select: none; }
.ideas.dragging * { user-select: none; }
.idea { flex: 0 0 100%; scroll-snap-align: start; border-radius: 8px; padding: 12px; box-shadow: inset 0 0 0 1px rgba(140,140,140,.3); animation: rise .3s cubic-bezier(.16,1,.3,1) both; }
/* Indicatore di pagina: il punto attivo si allunga in una pillola */
.pager { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 12px; }
.dots { display: flex; align-items: center; gap: 6px; }
.dot { all: unset; cursor: pointer; width: 8px; height: 8px; border-radius: 999px; background: rgba(0,0,0,.22); transition: width .4s cubic-bezier(.16,1,.3,1), background .25s ease, transform .2s ease; }
.dot:hover { background: rgba(0,0,0,.4); }
.dot[aria-current="true"] { width: 24px; background: #0a66c2; }
.dot:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.nav { all: unset; cursor: pointer; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; color: rgba(0,0,0,.6); transition: background .15s ease, opacity .2s ease; }
.nav:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.nav[disabled] { opacity: .3; cursor: default; background: none; }
.nav svg { width: 16px; height: 16px; }
.nav:focus-visible { outline: 2px solid #0a66c2; outline-offset: 1px; }
.count { min-width: 34px; text-align: center; font-size: 12px; color: rgba(0,0,0,.6); font-variant-numeric: tabular-nums; }
.idea h3 { margin: 0 0 2px; font-size: 14px; font-weight: 600; }
.angle { margin: 0 0 8px; font-size: 12px; color: rgba(0,0,0,.6); }
.text { margin: 0; font-size: 13px; white-space: pre-wrap; display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; user-select: text; }
.idea.open .text { -webkit-line-clamp: unset; display: block; }
.more { all: unset; cursor: pointer; margin-top: 2px; font-size: 12px; font-weight: 600; color: rgba(0,0,0,.6); }
.more:hover { color: rgba(0,0,0,.9); text-decoration: underline; }
.img { display: flex; gap: 8px; align-items: flex-start; margin: 10px 0 0; padding: 8px 10px; border-radius: 6px; background: #f4f2ee; font-size: 12px; color: rgba(0,0,0,.75); }
.img svg { flex: none; width: 16px; height: 16px; margin-top: 1px; color: #1a707e; }
.link { color: #0a66c2; font-weight: 600; text-decoration: none; white-space: nowrap; }
.link:hover { text-decoration: underline; }
.based { margin: 8px 0 0; font-size: 11px; color: rgba(0,0,0,.55); }
.actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
@media (prefers-color-scheme: dark) {
  .root { color: rgba(255,255,255,.9); }
  .trigger { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .trigger:hover, .trigger[aria-expanded="true"] { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.12); }
  .panel { background: #1b1f23; box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 8px 24px rgba(0,0,0,.6); }
  .sub, .angle, .load, .more { color: rgba(255,255,255,.6); }
  .x { color: rgba(255,255,255,.6); }
  .x:hover { background: rgba(255,255,255,.08); }
  input { border-color: rgba(255,255,255,.6); }
  .btn { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .btn:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.1); }
  .btn.primary { background: #71b7fb; color: #000; }
  .btn.primary:hover { background: #a8d4ff; color: #000; }
  .idea { box-shadow: inset 0 0 0 1px rgba(255,255,255,.15); }
  .img { background: #000; color: rgba(255,255,255,.75); }
  .img svg { color: #7fd0dc; }
  .link { color: #71b7fb; }
  .based { color: rgba(255,255,255,.5); }
  .dot { background: rgba(255,255,255,.25); }
  .dot:hover { background: rgba(255,255,255,.45); }
  .dot[aria-current="true"] { background: #71b7fb; }
  .nav, .count { color: rgba(255,255,255,.6); }
  .nav:hover { background: rgba(255,255,255,.08); color: #fff; }
  .err { color: #f5987e; }
}
@keyframes fadein { from { opacity: 0; } to { opacity: 1; } }
@keyframes pop { from { opacity: 0; transform: translateY(6px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
.write { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 4px 6px; }
.write .step { font-size: 13px; color: rgba(0,0,0,.6); min-height: 1.4em; text-align: center; animation: rise .3s ease both; }
@media (prefers-color-scheme: dark) { .write .step { color: rgba(255,255,255,.6); } }
`,
);

const SPARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 1.5c.5 2.9 1.7 4.1 4.6 4.6-2.9.5-4.1 1.7-4.6 4.6-.5-2.9-1.7-4.1-4.6-4.6 2.9-.5 4.1-1.7 4.6-4.6zM12.8 10.2c.2 1.2.8 1.8 2 2-1.2.2-1.8.8-2 2-.2-1.2-.8-1.8-2-2 1.2-.2 1.8-.8 2-2z"/></svg>';
const CHEVRON = (d: string) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const PHOTO = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.7" y="2.7" width="12.6" height="10.6" rx="2"/><circle cx="5.5" cy="6.3" r="1.3"/><path d="M2.5 12l3.8-3.6 2.6 2.4 2.2-2 2.9 2.9" stroke-linejoin="round"/></svg>';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/**
 * Idee per un post dentro il box «Crea post» di LinkedIn: un pulsante accanto
 * a «Pubblica» apre un pannello con proposte basate sulle attività recenti.
 * Tandem non pubblica: «Inserisci» mette il testo nel box, pubblichi tu.
 */
export class ComposerIdeas {
  private mo: MutationObserver | null = null;
  private timer: number | undefined;
  private dialog: HTMLElement | null = null;
  private host: HTMLElement | null = null;
  private root: HTMLElement | null = null;
  private trigger: HTMLButtonElement | null = null;
  private panel: HTMLElement | null = null;
  private raf = 0;
  private busy = false;

  start(): void {
    this.mo = new MutationObserver(() => {
      if (this.timer) return;
      this.timer = window.setTimeout(() => {
        this.timer = undefined;
        this.check();
      }, 400);
    });
    // Il box è un <dialog> che si apre cambiando l'attributo open: servono anche gli attributi.
    this.mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    this.check();
  }

  stop(): void {
    this.mo?.disconnect();
    clearTimeout(this.timer);
    this.detach();
  }

  /** Il box «Crea post»: una finestra di dialogo (oggi un <dialog> nativo) con un editor e il pulsante «Pubblica». */
  private findComposer(): HTMLElement | null {
    for (const d of document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"], [aria-modal="true"]')) {
      if (this.host?.contains(d)) continue;
      if (!d.querySelector('[contenteditable="true"], [role="textbox"]')) continue;
      if (this.publishButton(d)) return d;
    }
    return null;
  }

  private publishButton(scope: HTMLElement): HTMLElement | null {
    return [...scope.querySelectorAll<HTMLElement>('button')].find((b) => PUBLISH_RE.test((b.textContent || b.getAttribute('aria-label') || '').trim())) ?? null;
  }

  private check(): void {
    const dialog = this.findComposer();
    if (dialog === this.dialog) return;
    this.detach();
    if (dialog) this.attach(dialog);
  }

  private attach(dialog: HTMLElement): void {
    this.dialog = dialog;
    const host = document.createElement('div');
    // Sopra la finestra di LinkedIn, senza cambiarne gli stili.
    host.style.cssText =
      'position:fixed!important;inset:0!important;width:auto!important;height:auto!important;pointer-events:none!important;z-index:2147483000!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:visible!important;color:inherit!important;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = h('style');
    style.textContent = CSS;
    const root = h('div', linkedInIsDark() ? 'root li-dark' : 'root');
    const trigger = h('button', 'trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = SPARK;
    trigger.append(document.createTextNode(t('content.ideas.trigger')));
    trigger.title = t('content.ideas.triggerTitle');
    trigger.addEventListener('click', () => (this.panel ? this.closePanel() : void this.openPanel()));
    root.append(trigger);
    shadow.append(style, root);
    // Nessun evento nostro deve arrivare a LinkedIn (chiuderebbe la finestra o sposterebbe il focus).
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown', 'keyup', 'keypress', 'input', 'focusin']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }
    // Un <dialog> modale sta nel top layer e rende inerte il resto della pagina: il nostro host va dentro.
    (dialog.tagName === 'DIALOG' ? dialog : document.documentElement).append(host);
    // Come popover sale nel top layer: non viene tagliato dal box né spostato dalle sue trasformazioni.
    if (typeof host.showPopover === 'function') {
      host.setAttribute('popover', 'manual');
      try {
        host.showPopover();
      } catch {
        /* popover non disponibile: resta un normale elemento fisso */
      }
    }
    this.host = host;
    this.root = root;
    this.trigger = trigger;
    this.loop();
  }

  private detach(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.host?.remove();
    this.host = this.root = this.trigger = this.panel = null;
    this.dialog = null;
  }

  /** Il pulsante segue «Pubblica» (a sinistra della riga dei pulsanti in fondo), il pannello sta sopra il pulsante. */
  private loop = () => {
    if (!this.dialog?.isConnected || !this.trigger) {
      this.detach();
      return;
    }
    const publish = this.publishButton(this.dialog);
    if (publish) {
      const pr = publish.getBoundingClientRect();
      const cy = pr.top + pr.height / 2;
      // Altezza visibile: la pillola è spesso un elemento interno più basso dell'area cliccabile.
      const pill = [...publish.querySelectorAll<HTMLElement>('*')].map((e) => e.getBoundingClientRect()).find((r) => r.width >= pr.width * 0.8 && r.height > 0 && r.height <= pr.height);
      const height = Math.round(pill?.height ?? pr.height);
      // Il controllo più a sinistra sulla stessa riga di «Pubblica» (es. «Programmati», che è un link).
      let left = pr.left;
      for (const b of this.dialog.querySelectorAll<HTMLElement>('button, a, [role="button"]')) {
        if (b === publish || publish.contains(b)) continue;
        const r = b.getBoundingClientRect();
        if (r.width && Math.abs(r.top + r.height / 2 - cy) < 8 && r.right <= pr.left + 1 && pr.left - r.left < 200 && r.left < left) left = r.left;
      }
      const tr = this.trigger;
      tr.style.height = `${height}px`;
      tr.style.top = `${Math.round(cy - height / 2)}px`;
      tr.style.left = `${Math.round(left - tr.offsetWidth - 8)}px`;
      if (this.panel) {
        const p = this.panel;
        const x = Math.min(window.innerWidth - p.offsetWidth - 16, Math.max(16, pr.right - p.offsetWidth));
        const above = pr.top - p.offsetHeight - 10;
        p.style.left = `${Math.round(x)}px`;
        p.style.top = `${Math.round(above >= 16 ? above : Math.min(window.innerHeight - p.offsetHeight - 16, pr.bottom + 10))}px`;
      }
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private closePanel(): void {
    this.panel?.remove();
    this.panel = null;
    this.trigger?.setAttribute('aria-expanded', 'false');
    this.trigger?.focus();
  }

  private async openPanel(): Promise<void> {
    if (!this.root || !this.trigger) return;
    const panel = h('div', 'panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('content.ideas.title'));
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      // Esc chiude solo il nostro pannello, non il box di LinkedIn.
      e.preventDefault();
      this.closePanel();
    });
    const head = h('div', 'head');
    const close = h('button', 'x', '✕');
    close.setAttribute('aria-label', t('content.ideas.close'));
    close.addEventListener('click', () => this.closePanel());
    head.append(h('h2', '', t('content.ideas.title')), close);
    const sub = h('p', 'sub', t('content.ideas.sub'));
    const form = h('form', 'row');
    const input = h('input');
    input.placeholder = t('content.ideas.hintPlaceholder');
    input.setAttribute('aria-label', t('content.ideas.hintPlaceholder'));
    const go = h('button', 'btn primary', t('content.ideas.generate'));
    go.type = 'submit';
    form.append(input, go);
    const body = h('div');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.generate(body, go, input.value);
    });
    panel.append(head, sub, form, body);
    this.root.append(panel);
    this.panel = panel;
    this.trigger.setAttribute('aria-expanded', 'true');
    input.focus();
    // Le ultime idee restano disponibili: niente richiesta nuova se sono di oggi.
    const last = await postIdeasItem.getValue();
    if (last && Date.now() - last.at < 12 * 3_600_000 && this.panel === panel) {
      input.value = last.hint;
      this.renderIdeas(body, last.ideas);
    }
  }

  private async generate(body: HTMLElement, go: HTMLButtonElement, hint: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    go.disabled = true;
    const steps = [t('content.ideas.step1'), t('content.ideas.step2'), t('content.ideas.step3')];
    // Una mano che scrive righe stilizzate su un foglio, mentre l'AI prepara le idee.
    const load = h('div', 'write');
    load.setAttribute('role', 'status');
    load.insertAdjacentHTML('afterbegin', WRITING_SVG); // costante nostra
    const label = h('p', 'step', steps[0]);
    load.append(label);
    body.replaceChildren(load);
    let i = 0;
    const tick = window.setInterval(() => {
      label.textContent = steps[Math.min(++i, steps.length - 1)]!;
      label.style.animation = 'none';
      void label.offsetWidth;
      label.style.animation = '';
    }, 1900);
    try {
      const res = (await sendToBackground({ type: 'ideas:generate', hint })) as { ok: boolean; ideas?: PostIdea[]; error?: string } | undefined;
      if (!res?.ok || !res.ideas) throw new Error(res?.error ?? t('content.ideas.noResponse'));
      this.renderIdeas(body, res.ideas);
    } catch (err) {
      body.replaceChildren(h('p', 'err', t('content.ideas.failed', { error: err instanceof Error ? err.message : String(err) })));
    } finally {
      clearInterval(tick);
      this.busy = false;
      go.disabled = false;
    }
  }

  private renderIdeas(body: HTMLElement, ideas: PostIdea[]): void {
    const list = h('div', 'ideas');
    list.setAttribute('role', 'region');
    list.setAttribute('aria-roledescription', 'carousel');
    list.setAttribute('aria-label', t('content.ideas.title'));
    list.tabIndex = 0;
    ideas.forEach((idea, n) => {
      const card = h('article', 'idea');
      card.setAttribute('aria-roledescription', 'slide');
      card.setAttribute('aria-label', t('content.ideas.slide', { n: n + 1, total: ideas.length }));
      card.append(h('h3', '', idea.title));
      if (idea.angle) card.append(h('p', 'angle', idea.angle));
      const text = h('p', 'text', idea.text);
      card.append(text);
      const more = h('button', 'more', t('content.ideas.showAll'));
      more.type = 'button';
      more.addEventListener('click', () => {
        const open = card.classList.toggle('open');
        more.textContent = open ? t('content.ideas.showLess') : t('content.ideas.showAll');
      });
      card.append(more);
      if (idea.image.description) {
        const img = h('div', 'img');
        img.innerHTML = PHOTO;
        const span = h('span', '', `${t('content.ideas.image')} ${idea.image.description} `);
        if (idea.image.searchQuery) {
          const a = h('a', 'link', t('content.ideas.searchImages'));
          a.href = imageSearchUrl(idea.image.searchQuery);
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          span.append(a);
        }
        img.append(span);
        card.append(img);
      }
      if (idea.basedOn) card.append(h('p', 'based', t('content.ideas.basedOn', { reason: idea.basedOn })));
      const actions = h('div', 'actions');
      const copy = h('button', 'btn', t('content.ideas.copy'));
      copy.type = 'button';
      copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText(idea.text);
        copy.textContent = t('content.ideas.copied');
        window.setTimeout(() => (copy.textContent = t('content.ideas.copy')), 1400);
      });
      const insert = h('button', 'btn primary', t('content.ideas.insert'));
      insert.type = 'button';
      insert.addEventListener('click', () => {
        if (this.insert(idea.text)) this.closePanel();
        else {
          void navigator.clipboard.writeText(idea.text);
          insert.textContent = t('content.ideas.copiedFallback');
        }
      });
      actions.append(copy, insert);
      card.append(actions);
      list.append(card);
    });
    body.replaceChildren(list, this.pager(list, ideas.length));
  }

  /** Frecce, puntini e contatore sotto il carosello; seguono lo scorrimento (anche con trackpad o tastiera). */
  private pager(list: HTMLElement, total: number): HTMLElement {
    const pager = h('div', 'pager');
    if (total < 2) return pager;
    const prev = h('button', 'nav');
    prev.type = 'button';
    prev.innerHTML = CHEVRON('M10 3.5L5.5 8l4.5 4.5');
    prev.setAttribute('aria-label', t('content.ideas.prev'));
    const next = h('button', 'nav');
    next.type = 'button';
    next.innerHTML = CHEVRON('M6 3.5L10.5 8 6 12.5');
    next.setAttribute('aria-label', t('content.ideas.next'));
    const dots = h('div', 'dots');
    const count = h('span', 'count');
    count.setAttribute('aria-live', 'polite');
    const go = (i: number) => {
      const card = list.children[Math.max(0, Math.min(total - 1, i))] as HTMLElement | undefined;
      if (card) list.scrollTo({ left: card.offsetLeft - list.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const buttons = Array.from({ length: total }, (_, i) => {
      const d = h('button', 'dot');
      d.type = 'button';
      d.setAttribute('aria-label', t('content.ideas.slide', { n: i + 1, total }));
      d.addEventListener('click', () => go(i));
      dots.append(d);
      return d;
    });
    let current = -1;
    const update = () => {
      const i = Math.round(list.scrollLeft / Math.max(1, list.clientWidth + 12));
      if (i === current) return;
      current = i;
      buttons.forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
      prev.disabled = i === 0;
      next.disabled = i === total - 1;
      count.textContent = `${i + 1} / ${total}`;
    };
    let raf = 0;
    list.addEventListener('scroll', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    });
    // Trascinamento col mouse (con touch e trackpad lo scorrimento è già nativo).
    let drag: { x: number; left: number; t: number; moved: boolean; id: number; from: number } | null = null;
    list.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button, a, input')) return;
      drag = { x: e.clientX, left: list.scrollLeft, t: performance.now(), moved: false, id: e.pointerId, from: current };
    });
    list.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) {
        drag.moved = true;
        list.classList.add('dragging');
        list.setPointerCapture(e.pointerId);
        window.getSelection()?.removeAllRanges();
      }
      list.scrollLeft = drag.left - dx;
    });
    const endDrag = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.moved) return;
      const dx = e.clientX - d.x;
      const velocity = dx / Math.max(1, performance.now() - d.t);
      list.classList.remove('dragging');
      // Basta un trascinamento deciso (distanza o velocità) per passare alla card vicina.
      const step = Math.abs(dx) > list.clientWidth * 0.2 || Math.abs(velocity) > 0.5 ? (dx < 0 ? 1 : -1) : 0;
      go(d.from + step);
      // Il click che segue il rilascio non deve attivare pulsanti o link (solo quello, non i successivi).
      const swallow = (c: Event) => (c.stopPropagation(), c.preventDefault());
      list.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => list.removeEventListener('click', swallow, { capture: true }), 0);
    };
    list.addEventListener('pointerup', endDrag);
    list.addEventListener('pointercancel', endDrag);
    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));
    list.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') go(current + 1);
      else if (e.key === 'ArrowLeft') go(current - 1);
      else return;
      e.preventDefault();
    });
    update();
    pager.append(prev, dots, count, next);
    return pager;
  }

  /**
   * Mette il testo nell'editor del box: come un incolla (gestito dall'editor di
   * LinkedIn), altrimenti con insertText. Non pubblica nulla.
   */
  private insert(text: string): boolean {
    const editor = this.dialog?.querySelector<HTMLElement>('[contenteditable="true"], [role="textbox"]');
    if (!editor) return false;
    editor.focus();
    const before = editor.innerText.trim();
    try {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    } catch {
      /* ClipboardEvent con dati non supportato: si prova insertText */
    }
    if (editor.innerText.trim() === before) document.execCommand('insertText', false, text);
    return editor.innerText.trim() !== before;
  }
}
