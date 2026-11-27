import { t } from '@/lib/i18n';
import { selectorOverridesItem } from '@/lib/settings';
import { DEFAULT_SELECTORS } from '../selectors';
import { guessAuthorElement, guessTextElement, inferSelectors, snapToCard, type InferenceResult } from './infer';
import { PICKER_CSS } from './styles';
import { linkedInIsDark, themed } from '../theme';

type Step = 'card' | 'text' | 'author' | 'review';
interface Rect { x: number; y: number; w: number; h: number }

const stepLabel = (s: Exclude<Step, 'review'>): string => t(`content.picker.step${s === 'card' ? 'Card' : s === 'text' ? 'Text' : 'Author'}`);
const PAD = 6;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Molla leggermente sotto-smorzata: il riquadro "aggancia" il bersaglio con un piccolo rimbalzo. */
class Spring {
  pos = 0;
  vel = 0;
  target = 0;
  constructor(private k = 380, private d = 30) {}
  step(dt: number): boolean {
    const a = this.k * (this.target - this.pos) - this.d * this.vel;
    this.vel += a * dt;
    this.pos += this.vel * dt;
    if (Math.abs(this.target - this.pos) < 0.3 && Math.abs(this.vel) < 0.3) {
      this.pos = this.target;
      this.vel = 0;
      return false;
    }
    return true;
  }
  jump(v: number) {
    this.pos = this.target = v;
    this.vel = 0;
  }
}

function rectOf(el: Element, pad = PAD): Rect {
  const r = el.getBoundingClientRect();
  return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

/**
 * Selettore visuale: l'utente indica una card del feed (poi, se serve, testo e
 * autore) e ricaviamo nuovi selettori. L'overlay vive in uno shadow root
 * chiuso, viene rimosso alla fine e intercetta i click solo mentre è attivo.
 */
export class SelectorPicker {
  private host = h('div');
  private root: ShadowRoot;
  private layer = h('div', 'layer');
  private spot = h('div', 'spot');
  private ring = h('div', 'ring');
  private chip = h('div', 'chip');
  private halo = h('div', 'halo');
  private markText = h('div', 'mark text');
  private markAuthor = h('div', 'mark author');
  private dock = h('div', 'dock');
  /** Livello trasparente che riceve mouse e click: la pagina non vede niente finché il picker è aperto. */
  private catcher = h('div', 'catcher');

  private step: Step = 'card';
  private hovered: Element | null = null;
  private card: Element | null = null;
  private textEl: Element | null = null;
  private authorEl: Element | null = null;
  private result: InferenceResult | null = null;

  private box = { x: new Spring(), y: new Spring(), w: new Spring(), h: new Spring() };
  private cursor = { x: new Spring(600, 40), y: new Spring(600, 40) };
  private raf = 0;
  private lastT = 0;
  private pointer = { x: -100, y: -100 };

  constructor(private onClose: (saved: boolean) => void) {
    this.root = this.host.attachShadow({ mode: 'closed' });
    const style = h('style');
    style.textContent = themed(PICKER_CSS);
    this.layer.classList.toggle('li-dark', linkedInIsDark());
    this.markText.append(h('span', '', t('content.picker.markText')));
    this.markAuthor.append(h('span', '', t('content.picker.markAuthor')));
    this.layer.append(h('div', 'scrim'), this.catcher, this.spot, this.markText, this.markAuthor, this.ring, this.chip, this.halo, this.dock);
    this.catcher.addEventListener('pointermove', this.onMove);
    this.catcher.addEventListener('click', this.onCatcherClick);
    this.catcher.addEventListener('wheel', this.onWheel, { passive: false });
    this.catcher.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.append(style, this.layer);
  }

  open(): void {
    document.documentElement.append(this.host);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onScroll);
    this.renderDock();
    requestAnimationFrame(() => this.layer.classList.add('ready'));
    this.loop(performance.now());
  }

  close(saved = false): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onScroll);
    this.layer.classList.remove('ready');
    setTimeout(() => this.host.remove(), reduceMotion() ? 0 : 300);
    this.onClose(saved);
  }

  // ---------------------------------------------------------------- input

  private onMove = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY };
    this.updateHover();
  };

  private onCatcherClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    this.pointer = { x: e.clientX, y: e.clientY };
    this.updateHover();
    this.choose();
  };

  /** Elemento della pagina sotto il cursore, ignorando l'overlay. */
  private pageElementAt(x: number, y: number): Element | null {
    return document.elementsFromPoint(x, y).find((el) => el !== this.host && !this.host.contains(el)) ?? null;
  }

  /** La rotella sul livello trasparente scorre il contenitore della pagina sotto il cursore. */
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    let el = this.pageElementAt(e.clientX, e.clientY);
    while (el && el !== document.documentElement) {
      const style = getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) break;
      el = el.parentElement;
    }
    (el ?? document.scrollingElement ?? document.documentElement).scrollBy({ top: e.deltaY, left: e.deltaX });
    this.onScroll();
  };

  private onScroll = () => {
    this.updateHover();
    this.placeMarks();
  };

  private updateHover(): void {
    if (this.step === 'review') return;
    const under = this.pageElementAt(this.pointer.x, this.pointer.y);
    const target = under ? this.snap(under) : null;
    this.setTarget(target ?? (this.step === 'card' ? null : this.card));
  }

  /** Effetto magnetico: dal punto sotto il cursore si aggancia al bersaglio sensato più vicino. */
  private snap(el: Element): Element | null {
    if (this.step === 'card') return snapToCard(el);
    if (!this.card || !this.card.contains(el)) return null;
    if (this.step === 'author') {
      return el.closest(DEFAULT_SELECTORS.profileLink) ?? (el.textContent && el.textContent.trim().length < 80 ? el : null);
    }
    // Testo: il più piccolo antenato con un blocco di testo consistente.
    let cur: Element | null = el;
    while (cur && cur !== this.card) {
      if ((cur.textContent ?? '').trim().length >= 40) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (this.step === 'card') this.close();
      else this.back();
    } else if (e.key === 'Enter' && this.step !== 'card') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.next();
    }
  };

  // ---------------------------------------------------------------- flow

  private choose(): void {
    const target = this.hovered;
    if (!target) return;
    this.pulse();
    if (this.step === 'card') {
      this.card = target;
      this.textEl = guessTextElement(target);
      this.authorEl = guessAuthorElement(target, this.textEl);
      this.go('text');
    } else if (this.step === 'text') {
      this.textEl = target;
      this.go('author');
    } else if (this.step === 'author') {
      this.authorEl = target;
      this.go('review');
    }
  }

  private next(): void {
    if (this.step === 'text') this.go('author');
    else if (this.step === 'author') this.go('review');
    else if (this.step === 'review') void this.save();
  }

  private back(): void {
    const order: Step[] = ['card', 'text', 'author', 'review'];
    const prev = order[Math.max(0, order.indexOf(this.step) - 1)]!;
    if (prev === 'card') {
      this.card = this.textEl = this.authorEl = null;
      this.ring.classList.remove('locked');
    }
    this.go(prev);
  }

  private go(step: Step): void {
    this.step = step;
    this.ring.classList.toggle('locked', step !== 'card');
    if (step === 'review') {
      // L'autore scelto a mano conta solo se diverso da quello che l'euristica trova da sola.
      const auto = this.card ? guessAuthorElement(this.card, this.textEl) : null;
      this.result = this.card
        ? inferSelectors(this.card, { text: this.textEl, author: this.authorEl === auto ? null : this.authorEl })
        : null;
      this.setTarget(this.card);
    } else {
      this.setTarget(step === 'card' ? null : this.card);
    }
    this.chip.textContent = this.chipLabel();
    this.halo.style.opacity = step === 'review' ? '0' : '';
    // In revisione il cursore torna normale e la pagina resta comunque coperta.
    this.catcher.style.cursor = step === 'review' ? 'default' : '';
    this.placeMarks();
    this.renderDock();
  }

  private async save(): Promise<void> {
    if (!this.result) return;
    await selectorOverridesItem.setValue(this.result.overrides);
    this.dock.replaceChildren(h('div', 'msg ok', t('content.picker.saved', { count: this.result.posts.length })));
    setTimeout(() => this.close(true), reduceMotion() ? 400 : 1200);
  }

  // ---------------------------------------------------------------- render

  private setTarget(el: Element | null): void {
    if (el === this.hovered) return;
    const first = !this.hovered;
    this.hovered = el;
    this.layer.classList.toggle('has-target', !!el);
    this.halo.classList.toggle('snapped', !!el);
    if (!el) return;
    const r = rectOf(el);
    if (first || reduceMotion()) {
      this.box.x.jump(r.x);
      this.box.y.jump(r.y);
      this.box.w.jump(r.w);
      this.box.h.jump(r.h);
    } else {
      this.retarget(r);
      this.pulse();
    }
    this.chip.textContent = this.chipLabel();
  }

  private retarget(r: Rect): void {
    this.box.x.target = r.x;
    this.box.y.target = r.y;
    this.box.w.target = r.w;
    this.box.h.target = r.h;
  }

  private chipLabel(): string {
    switch (this.step) {
      case 'card':
        return t('content.picker.chipCard');
      case 'text':
        return t('content.picker.chipText');
      case 'author':
        return t('content.picker.chipAuthor');
      default:
        return t('content.picker.chipChosen');
    }
  }

  private pulse(): void {
    this.ring.classList.remove('pulse');
    void this.ring.offsetWidth;
    this.ring.classList.add('pulse');
  }

  private placeMarks(): void {
    const show = this.step !== 'card';
    const place = (mark: HTMLElement, el: Element | null) => {
      mark.classList.toggle('on', show && !!el);
      if (!show || !el) return;
      const r = rectOf(el, 3);
      Object.assign(mark.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    };
    place(this.markText, this.textEl);
    place(this.markAuthor, this.authorEl);
  }

  private loop = (t: number) => {
    const dt = Math.min(0.032, (t - this.lastT) / 1000 || 0.016);
    this.lastT = t;
    // Il bersaglio può muoversi (scroll, lazy load): si insegue sempre il rettangolo aggiornato.
    if (this.hovered) this.retarget(rectOf(this.hovered));
    // L'alone sta esattamente sotto il cursore: niente ritardo né attrazione, altrimenti sembra sfasato.
    this.cursor.x.jump(this.pointer.x);
    this.cursor.y.jump(this.pointer.y);
    if (reduceMotion()) {
      for (const s of Object.values(this.box)) s.jump(s.target);
    } else {
      for (const s of Object.values(this.box)) s.step(dt);
    }
    const { x, y, w, h: hh } = { x: this.box.x.pos, y: this.box.y.pos, w: this.box.w.pos, h: this.box.h.pos };
    for (const el of [this.spot, this.ring]) {
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${Math.max(0, w)}px`;
      el.style.height = `${Math.max(0, hh)}px`;
    }
    this.chip.style.transform = `translate(${x}px, ${Math.max(8, y - 30)}px)`;
    this.halo.style.transform = `translate(${this.cursor.x.pos}px, ${this.cursor.y.pos}px)`;
    this.raf = requestAnimationFrame(this.loop);
  };

  private renderDock(): void {
    const steps = h('div', 'steps');
    const order: Exclude<Step, 'review'>[] = ['card', 'text', 'author'];
    order.forEach((s, i) => {
      if (i) steps.append(h('div', 'sep'));
      const idx = order.indexOf(this.step as Exclude<Step, 'review'>);
      const state = this.step === 'review' || i < idx ? 'done' : i === idx ? 'active' : '';
      const item = h('div', `step ${state}`);
      item.append(h('i', '', state === 'done' ? '✓' : String(i + 1)), document.createTextNode(stepLabel(s)));
      steps.append(item);
    });

    const msg = h('div', 'msg');
    const hint = h('div', 'muted');
    const row = h('div', 'row');
    const btn = (label: string, onClick: () => void, cls = '') => {
      const b = h('button', cls, label);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };
    const cancel = btn(t('content.picker.cancel'), () => this.close());

    if (this.step === 'card') {
      msg.textContent = t('content.picker.cardMsg');
      hint.textContent = t('content.picker.cardHint');
      row.append(h('div', 'grow'), cancel);
    } else if (this.step === 'text') {
      msg.textContent = this.textEl ? t('content.picker.textMsgOk') : t('content.picker.chipText');
      hint.textContent = t('content.picker.textHint');
      row.append(btn(t('content.picker.back'), () => this.back(), 'secondary'), h('div', 'grow'), cancel, btn(t('content.picker.next'), () => this.next(), 'primary'));
    } else if (this.step === 'author') {
      msg.textContent = this.authorEl ? t('content.picker.authorMsgOk') : t('content.picker.chipAuthor');
      hint.textContent = t('content.picker.authorHint');
      row.append(btn(t('content.picker.back'), () => this.back(), 'secondary'), h('div', 'grow'), cancel, btn(t('content.picker.next'), () => this.next(), 'primary'));
    } else {
      const r = this.result;
      if (!r) {
        msg.className = 'msg err';
        msg.textContent = t('content.picker.failMsg');
        hint.textContent = t('content.picker.failHint');
        row.append(btn(t('content.picker.back'), () => this.back(), 'secondary'), h('div', 'grow'), cancel, btn(t('content.picker.retry'), () => this.back(), 'primary'));
      } else {
        const n = r.posts.length;
        msg.className = `msg ${n >= 2 ? 'ok' : 'warn'}`;
        msg.textContent = t('content.picker.found', { count: n });
        hint.textContent = n >= 2 ? t('content.picker.foundHintOk') : t('content.picker.foundHintLow');
        const sample = h('div', 'sample');
        for (const p of r.posts.slice(0, 6)) sample.append(h('span', '', p.authorName || t('content.picker.noName')));
        row.append(btn(t('content.picker.back'), () => this.back(), 'secondary'), h('div', 'grow'), cancel, btn(t('content.picker.save'), () => void this.save(), 'primary'));
        this.dock.replaceChildren(steps, msg, hint, sample, row);
        return;
      }
    }
    this.dock.replaceChildren(steps, msg, hint, row);
  }
}
