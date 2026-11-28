import { extractUrnPairs, URN_EVENT } from '@/lib/linkedin/urn-map';
import { sendToBackground } from '@/lib/messaging';
import type { RawPost } from '@/lib/types';
import { selectorHealthItem, type SelectorHealth } from '@/lib/settings';
import { extractPost, safeQueryAll } from './extract';
import { cardQuery, DEFAULT_SELECTORS, type Selectors } from './selectors';

/** Permanenza minima in vista prima della cattura (la card è stata letta, non solo sfiorata). */
const VISIBLE_MS = 600;
/** Una card conta come "in vista" se ne è visibile metà, o se occupa almeno questa quota della finestra (card alte). */
const VIEW_SHARE = 0.35;
/** Card visibile ma non ancora leggibile (LinkedIn la completa dopo): nuovo tentativo dopo una modifica del DOM. */
const STALE_RETRY_MS = 250;
const STALE_MAX_ATTEMPTS = 8;
const URN_RETRY_MS = 1500;
const URN_RETRIES = 2;
const SEND_DEBOUNCE_MS = 800;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const URN_RE = /^urn:li:(activity|ugcPost|share):\d{10,25}$/;
const HEALTH_INTERVAL_MS = 5000;
/** Tempo concesso al feed per caricarsi prima di giudicare i selettori. */
const HEALTH_GRACE_MS = 8000;

/**
 * Osserva il feed in modo passivo: registra solo le card rimaste visibili per
 * almeno un secondo (cioè lette davvero) e non tocca mai il DOM della pagina.
 */
export class FeedObserver {
  private urns = new Map<string, string>();
  private captured = new Set<string>();
  private timers = new Map<Element, number>();
  /** Card attualmente in vista (secondo VIEW_SHARE). */
  private inView = new Set<Element>();
  /** Card in vista che non si sono lasciate leggere: tentativi fatti. */
  private stale = new Map<Element, number>();
  private scanQueued = false;
  private outbox: RawPost[] = [];
  private sendTimer: number | undefined;
  private io: IntersectionObserver;
  private mo: MutationObserver;
  private onPairs = (e: Event) => {
    try {
      this.addPairs(JSON.parse(String((e as CustomEvent<unknown>).detail)));
    } catch {
      /* evento malformato: ignorato */
    }
  };
  /** Notificato a ogni post catturato (usato dall'auto-scroll). */
  onCapture: (() => void) | null = null;
  /** Card e post riconosciuti (anche già catturati): usato dai badge in pagina. */
  onPost: ((card: Element, post: RawPost) => void) | null = null;
  /** Ogni card del feed vista dallo scan: i badge seguono le card ricreate da LinkedIn. */
  onCard: ((card: Element) => void) | null = null;
  private sel: Selectors = DEFAULT_SELECTORS;
  private healthTimer: number | undefined;
  private startedAt = 0;
  private lastHealth: SelectorHealth['state'] = 'unknown';
  /** In pausa mentre l'utente usa il picker. */
  paused = false;

  constructor() {
    // Più soglie: le card alte non arrivano mai al 50% senza scorrere molto, conta anche la quota di finestra occupata.
    this.io = new IntersectionObserver((entries) => this.onIntersect(entries), { threshold: [0, 0.15, 0.3, 0.5, 0.75, 1] });
    this.mo = new MutationObserver(() => this.queueScan());
  }

  start(): void {
    document.addEventListener(URN_EVENT, this.onPairs);
    // Coppie token → URN del primo caricamento, negli script inline della pagina.
    for (const s of document.querySelectorAll('script:not([src])')) {
      const text = s.textContent ?? '';
      if (text.includes('commentsSectionAnchor-')) this.addPairs(extractUrnPairs(text));
    }
    this.mo.observe(document.body, { childList: true, subtree: true });
    this.scan();
    this.startedAt = Date.now();
    this.healthTimer = window.setInterval(() => void this.checkHealth(), HEALTH_INTERVAL_MS);
  }

  /** Applica nuovi selettori (default o override salvati col picker). */
  setSelectors(sel: Selectors): void {
    this.sel = sel;
    this.observed = new WeakSet();
    this.lastHealth = 'unknown';
    this.startedAt = Date.now();
    this.scan();
  }

  /**
   * Controlla se i selettori riconoscono ancora i post. "broken" quando la
   * pagina mostra contenuti da post ma nessuna card viene riconosciuta, o
   * quando le card trovate non producono nessun post estraibile.
   */
  private async checkHealth(): Promise<void> {
    if (this.paused || document.hidden || Date.now() - this.startedAt < HEALTH_GRACE_MS) return;
    const cards = safeQueryAll(document, cardQuery(this.sel)).slice(0, 15);
    const extracted = cards.filter((c) => extractPost(c, () => undefined, 0, this.sel)).length;
    const broken = (cards.length === 0 && pageHasPosts()) || (cards.length >= 3 && extracted === 0);
    const state = broken ? 'broken' : cards.length ? 'ok' : 'unknown';
    if (state === this.lastHealth) return;
    this.lastHealth = state;
    await selectorHealthItem.setValue({ state, candidates: cards.length, extracted, checkedAt: Date.now() });
  }

  stop(): void {
    clearInterval(this.healthTimer);
    document.removeEventListener(URN_EVENT, this.onPairs);
    this.mo.disconnect();
    this.io.disconnect();
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.inView.clear();
    this.stale.clear();
    this.flush();
  }

  get count(): number {
    return this.captured.size;
  }

  /** L'evento può arrivare da qualsiasi script della pagina: si accettano solo valori ben formati. */
  private addPairs(pairs: unknown): void {
    if (!Array.isArray(pairs)) return;
    for (const pair of pairs.slice(0, 500)) {
      if (!Array.isArray(pair)) continue;
      const [token, urn] = pair as unknown[];
      if (typeof token === 'string' && typeof urn === 'string' && TOKEN_RE.test(token) && URN_RE.test(urn)) {
        this.urns.set(token, urn);
      }
    }
  }

  private observed = new WeakSet<Element>();

  /** LinkedIn modifica il DOM di continuo (anche al passaggio del mouse): uno scan per frame basta. */
  private queueScan(): void {
    if (this.scanQueued) return;
    this.scanQueued = true;
    requestAnimationFrame(() => {
      this.scanQueued = false;
      this.scan();
    });
  }

  private scan(): void {
    for (const card of safeQueryAll(document, cardQuery(this.sel))) {
      this.onCard?.(card);
      if (this.observed.has(card)) continue;
      this.observed.add(card);
      this.io.observe(card);
    }
    // Card in vista ma incomplete al primo tentativo: il DOM è cambiato, si riprova.
    for (const [card, attempts] of this.stale) {
      if (!card.isConnected || attempts >= STALE_MAX_ATTEMPTS) {
        this.stale.delete(card);
        continue;
      }
      if (this.inView.has(card) && !this.timers.has(card)) {
        this.timers.set(card, window.setTimeout(() => this.capture(card, 0), STALE_RETRY_MS));
      }
    }
  }

  private onIntersect(entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
      const { target } = entry;
      const pending = this.timers.get(target);
      const viewport = entry.rootBounds?.height || window.innerHeight;
      const seen = entry.isIntersecting && (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= viewport * VIEW_SHARE);
      if (!seen) {
        if (pending) clearTimeout(pending);
        this.timers.delete(target);
        this.inView.delete(target);
        continue;
      }
      this.inView.add(target);
      if (pending) continue;
      this.timers.set(target, window.setTimeout(() => this.capture(target, 0), VISIBLE_MS));
    }
  }

  private capture(card: Element, attempt: number): void {
    this.timers.delete(card);
    if (this.paused) return;
    const post = extractPost(card, (t) => this.urns.get(t), Date.now(), this.sel);
    if (!post) {
      // Ancora incompleta (o non è un post): si riprova quando LinkedIn la aggiorna.
      this.stale.set(card, (this.stale.get(card) ?? 0) + 1);
      return;
    }
    this.stale.delete(card);
    if (this.captured.has(post.urn)) {
      this.onPost?.(card, post);
      return;
    }
    // L'URN può arrivare poco dopo il render: qualche tentativo prima del ripiego.
    if (!post.hasRealUrn && attempt < URN_RETRIES) {
      window.setTimeout(() => this.capture(card, attempt + 1), URN_RETRY_MS);
      return;
    }
    this.captured.add(post.urn);
    this.io.unobserve(card);
    this.inView.delete(card);
    this.outbox.push(post);
    this.onCapture?.();
    this.onPost?.(card, post);
    clearTimeout(this.sendTimer);
    this.sendTimer = window.setTimeout(() => this.flush(), SEND_DEBOUNCE_MS);
  }

  private flush(): void {
    if (!this.outbox.length) return;
    const posts = this.outbox;
    this.outbox = [];
    void sendToBackground({ type: 'posts:captured', posts }).catch(() => undefined);
    void sendToBackground({ type: 'post:seen', count: posts.length }).catch(() => undefined);
  }
}

/** Euristica indipendente dai selettori: la pagina contiene blocchi che sembrano post. */
function pageHasPosts(): boolean {
  const main = document.querySelector('main') ?? document.body;
  const profileLinks = main.querySelectorAll('a[href*="/in/"], a[href*="/company/"]').length;
  if (profileLinks < 5) return false;
  let longBlocks = 0;
  for (const el of main.querySelectorAll('span, p, div')) {
    if (el.children.length <= 3 && (el.textContent ?? '').length > 200) longBlocks++;
    if (longBlocks >= 3) return true;
  }
  return false;
}
