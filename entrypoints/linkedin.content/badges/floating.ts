import { BADGE_CSS } from './styles';

export interface Placement {
  /** Elemento della pagina da seguire: se esce dal DOM, l'elemento flottante viene rimosso. */
  anchor: Element;
  /** Posiziona `el` (coordinate della finestra) dato il rettangolo dell'ancora. */
  place: (el: HTMLElement, rect: DOMRect, view: { top: number; width: number; height: number }) => void;
  onRemove?: () => void;
}

/**
 * Livello unico fuori dalle card (che tagliano il contenuto con overflow
 * hidden): popover, guida, anello sul pulsante e conferme vivono qui e
 * seguono il loro bersaglio a ogni frame, anche quando il post si espande o
 * la pagina scorre. Si nascondono sotto la barra in alto di LinkedIn.
 */
export class FloatingLayer {
  readonly root: HTMLElement;
  private host: HTMLElement;
  private items = new Map<HTMLElement, Placement>();
  private raf = 0;

  constructor() {
    this.host = document.createElement('div');
    this.host.style.cssText =
      'position:fixed!important;inset:0!important;pointer-events:none!important;z-index:900!important;margin:0!important;padding:0!important;border:0!important;';
    const shadow = this.host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = BADGE_CSS;
    this.root = document.createElement('div');
    this.root.className = 'float-root';
    shadow.append(style, this.root);
    // Nessun evento dei nostri elementi deve arrivare a LinkedIn.
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) {
      this.host.addEventListener(type, (e) => e.stopPropagation());
    }
    document.documentElement.append(this.host);
  }

  contains(target: EventTarget | null, path?: EventTarget[]): boolean {
    return (path ?? []).includes(this.host) || target === this.host;
  }

  add(el: HTMLElement, placement: Placement): void {
    this.items.set(el, placement);
    this.root.append(el);
    this.tick();
    if (!this.raf) this.loop();
  }

  has(el: HTMLElement): boolean {
    return this.items.has(el);
  }

  remove(el: HTMLElement): void {
    const p = this.items.get(el);
    this.items.delete(el);
    el.remove();
    p?.onRemove?.();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const el of [...this.items.keys()]) this.remove(el);
    this.host.remove();
  }

  /** Bordo inferiore della barra fissa di LinkedIn (o 0 se non c'è). */
  private headerBottom(): number {
    const nav = document.querySelector('#global-nav, header.global-nav, body > header, header');
    if (!nav) return 0;
    const style = getComputedStyle(nav);
    if (style.position !== 'fixed' && style.position !== 'sticky') return 0;
    return Math.max(0, nav.getBoundingClientRect().bottom);
  }

  private tick(): void {
    const view = { top: this.headerBottom(), width: window.innerWidth, height: window.innerHeight };
    for (const [el, p] of this.items) {
      if (!p.anchor.isConnected) {
        this.remove(el);
        continue;
      }
      const rect = p.anchor.getBoundingClientRect();
      const visible = rect.width > 0 && rect.bottom > view.top && rect.top < view.height;
      el.style.visibility = visible ? '' : 'hidden';
      if (visible) p.place(el, rect, view);
    }
  }

  private loop = () => {
    this.tick();
    this.raf = this.items.size ? requestAnimationFrame(this.loop) : 0;
  };
}
