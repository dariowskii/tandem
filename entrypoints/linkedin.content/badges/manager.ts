import { t } from '@/lib/i18n';
import type { PostBadgeStatus } from '@/lib/messaging';
import { sendToBackground } from '@/lib/messaging';
import { normalizeProfile, type Relations } from '@/lib/profiles';
import { classifyAuthor, manualRelation, personKey, RELATIONSHIP_LABELS, type PersonKind, type Relationship } from '@/lib/relationships';
import { dbVersionItem, profilesItem, settingsItem } from '@/lib/settings';
import { pipelineItem } from '@/lib/pipeline';
import { commentUrnFromKey } from '@/lib/comment-advice-store';
import { learnMenuLabels, MENU_ORDER, reactionFromLabel, reactionLabelsItem } from '@/lib/linkedin/reactions';
import type { RawPost } from '@/lib/types';
import type { Reaction } from '@/lib/constants';
import { cardToken } from '../extract';
import { avatarRadius, findAvatar } from './avatar';
import { FloatingLayer } from './floating';
import { BADGE_CSS, MARK_SVG } from './styles';
import { themed, watchTheme } from '../theme';

/** Stili con il tema di LinkedIn (non del sistema): vedi theme.ts. */
const CSS = themed(BADGE_CSS);

/** Bersaglio: segnale di lead nel badge. */
const SIGNAL_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/></svg>';

const REACTION_EMOJI: Record<string, string> = {
  like: '👍',
  celebrate: '👏',
  support: '🤝',
  love: '❤️',
  insightful: '💡',
  funny: '😄',
};
const RELATION_COLOR: Record<Exclude<Relationship, 'other'>, string> = {
  lead: '#a78bfa',
  colleague: '#34d399',
  competitor: '#fb7185',
  watch: '#38bdf8',
};
const BURST_COLORS = ['#f59e0b', '#22d3ee', '#a78bfa', '#34d399', '#fb7185'];

type CoachKind = 'react' | 'comment' | 'repost';

/** Box commento di LinkedIn sotto un post tracciato, mentre l'utente scrive. */
/** Pulsanti di invio del box commento di LinkedIn (IT/EN): servono a riconoscerlo, non sono testi nostri. */
const GLOBE_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="6.3"/><path d="M1.8 8h12.4M8 1.7c1.8 1.9 2.7 4 2.7 6.3s-.9 4.4-2.7 6.3M8 1.7C6.2 3.6 5.3 5.7 5.3 8s.9 4.4 2.7 6.3"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

const SUBMIT_RE = /^(commenta|comment|pubblica|post|rispondi|reply|invia)$/i;

interface Composer {
  editor: HTMLElement;
  button: HTMLButtonElement | null;
  savedText: string | null;
  lastText: string;
  /** Pulsante «Commenta» di LinkedIn accanto a cui si allinea il nostro. */
  submit?: HTMLElement | null;
  submitCheckedAt?: number;
}

interface Entry {
  composer: Composer | null;
  wrap: HTMLElement;
  companions: HTMLElement;
  coach: HTMLElement | null;
  ring: HTMLElement | null;
  coachTimer: number | undefined;
  coachShown: boolean;
  urn: string;
  token: string | null;
  post: RawPost;
  card: Element;
  host: HTMLElement;
  pill: HTMLButtonElement;
  pop: HTMLElement;
  status: PostBadgeStatus | null;
  /** Chiave dell'ultimo stato disegnato: evita animazioni ripetute senza cambi reali. */
  drawn: string;
  celebrated: boolean;
  /** Fase mostrata ora e quelle in attesa: ognuna resta visibile almeno PHASE_MIN_MS. */
  phase: Phase | null;
  phaseSince: number;
  phaseQueue: Phase[];
  phaseTimer: number | undefined;
  /** Link dell'avatar dell'autore (se trovato) e anello che lo circonda. */
  avatar: HTMLElement | null;
  avRing: HTMLElement;
  /** La card è entrata in vista (almeno il 10%): da qui il badge si mostra e si anima. */
  revealed: boolean;
  /** Ultimo stato dell'anello (relazione e segnale): i cambi fanno partire i coriandoli. */
  ringState?: string;
  /** Coriandoli in attesa che la card entri in vista. */
  burstPending?: boolean;
}

/** Quota della card che deve entrare nella finestra perché il badge compaia (con la sua animazione). */
const REVEAL_RATIO = 0.1;

type Phase = NonNullable<PostBadgeStatus['phase']>;
/** Durata minima di ogni fase nel badge: le fasi rapide (memoria, immagini) si vedono comunque. */
const PHASE_MIN_MS = 750;

/** Glifo animato nel cerchio del badge, per fase (markup nostro, nessun dato esterno). */
export const PHASE_GLYPH: Record<Phase | 'queued', string> = {
  queued: '<i class="g g-dots"><b></b><b></b><b></b></i>',
  memory: '<i class="g g-cards"><b></b><b></b><b></b></i>',
  semantic: '<i class="g g-orbit"><b></b><b></b><b></b><s></s></i>',
  images: '<i class="g g-image"><b></b><s></s></i>',
  model: '',
  saving: '<svg class="g g-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="#01754f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/**
 * Badge sulle card del feed, collegati all'id del post. Ogni badge è un host
 * con shadow root chiuso inserito come primo figlio della card: gli stili non
 * toccano la pagina e i click non arrivano a LinkedIn.
 */
export class BadgeManager {
  private entries = new Map<string, Entry>();
  private byToken = new Map<string, string>();
  private relations: Relations = normalizeProfile({}).relations;
  private enabled = true;
  private refreshTimer: number | undefined;
  private unwatch: (() => void)[] = [];
  /** Popover, guida e pulsanti flottanti: fuori dalle card, che li taglierebbero. */
  private floating: FloatingLayer | null = null;
  /** LinkedIn in tema scuro. */
  private dark = false;
  private openPop: Entry | null = null;
  /** Toolbar della relazione, aperta passando sopra l'avatar dell'autore. */
  private bar: { el: HTMLElement; entry: Entry } | null = null;
  private barOpenTimer: number | undefined;
  private barCloseTimer: number | undefined;
  private byAvatar = new WeakMap<Element, Entry>();
  private byCard = new WeakMap<Element, Entry>();
  /** I post si agganciano appena compaiono nel DOM; il badge aspetta che la card entri in vista. */
  private revealer: IntersectionObserver | null = null;
  /** Relazioni senza le persone etichettate: se cambiano, si ridisegna tutto. */
  private relationsSig = '';

  async start(): Promise<void> {
    const loadRelations = async () => {
      const [settings, profiles] = await Promise.all([settingsItem.getValue(), profilesItem.getValue()]);
      this.relations = normalizeProfile(profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0]).relations;
      this.enabled = settings.pageBadges !== false;
      if (!this.enabled) this.clear();
      // Etichettare una persona cambia solo le sue card: niente ridisegno completo.
      const sig = JSON.stringify({ ...this.relations, people: null });
      this.redrawAll(sig !== this.relationsSig);
      this.relationsSig = sig;
      this.fillBar();
    };
    this.floating = new FloatingLayer(CSS);
    this.revealer = new IntersectionObserver(
      (list) => {
        for (const it of list) {
          const entry = this.byCard.get(it.target);
          if (entry && it.isIntersecting && it.intersectionRatio >= REVEAL_RATIO - 0.001) this.reveal(entry);
        }
      },
      { threshold: REVEAL_RATIO },
    );
    this.unwatch.push(
      watchTheme((dark) => {
        this.dark = dark;
        this.floating?.root.classList.toggle('li-dark', dark);
        for (const e of this.entries.values()) {
          e.wrap.classList.toggle('li-dark', dark);
          e.avRing.classList.toggle('li-dark', dark);
        }
      }),
    );
    await loadRelations();
    this.learned = (await reactionLabelsItem.getValue()) ?? {};
    this.unwatch.push(reactionLabelsItem.watch((m) => (this.learned = m ?? {})));
    this.unwatch.push(settingsItem.watch(() => void loadRelations()), profilesItem.watch(() => void loadRelations()));
    this.unwatch.push(dbVersionItem.watch(() => this.scheduleRefresh()));
    // Fasi del batch in corso (memoria, ricerca semantica, immagini, modello, salvataggio).
    this.unwatch.push(
      pipelineItem.watch((p) => {
        if (!p) return;
        for (const urn of p.urns) {
          const entry = this.entries.get(urn);
          if (entry) this.pushPhase(entry, p.phase);
        }
      }),
    );
    // Il layout della card cambia con la larghezza della finestra: si riallinea.
    let resizeTimer: number | undefined;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => this.entries.forEach((e) => this.place(e)), 150);
    };
    window.addEventListener('resize', onResize);
    this.unwatch.push(() => window.removeEventListener('resize', onResize));

    // Click fuori (o Esc) chiude il popover aperto.
    const onOutside = (e: Event) => {
      const open = this.openPop;
      if (this.bar && !this.floating?.contains(e.target, e.composedPath())) this.closeBar();
      if (!open) return;
      const path = e.composedPath();
      if (path.includes(open.host) || this.floating?.contains(e.target, path)) return;
      this.closePop();
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        this.closePop();
        this.closeBar();
      }
    };
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onEsc, true);
    this.unwatch.push(() => {
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onEsc, true);
    });

    // Box commento di LinkedIn: si ascolta cosa scrive l'utente (senza toccare l'editor).
    const onInput = (e: Event) => this.onComposerInput(e);
    const onClick = (e: MouseEvent) => this.onComposerSubmit(e);
    const onReaction = (e: MouseEvent) => this.onReactionClick(e);
    const onHover = (e: PointerEvent) => {
      this.trackReactionHover(e);
      this.onAvatarHover(e);
    };
    document.addEventListener('input', onInput, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('click', onReaction, true);
    document.addEventListener('pointerover', onHover, true);
    this.unwatch.push(() => {
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('click', onReaction, true);
      document.removeEventListener('pointerover', onHover, true);
    });
  }

  // ------------------------------------------------------------ reazioni

  /** Card su cui l'utente ha aperto (o sta aprendo) il menu reazioni: il menu può vivere fuori dalla card. */
  private reactionEntry: { entry: Entry; at: number } | null = null;

  /** Etichette del menu reazioni imparate nella lingua dell'utente. */
  private learned: Record<string, Reaction> = {};

  private reactionFromLabel(label: string): Reaction | null {
    return reactionFromLabel(label, this.learned);
  }

  /**
   * Menu reazioni del post appena sorvolato: il gruppo di sei pulsanti che
   * contiene `btn`, vicino al pulsante «Consiglia» di quel post. Null altrimenti
   * (per esempio il menu di un commento, o un altro gruppo di pulsanti).
   */
  private reactionMenu(btn: Element): HTMLElement[] | null {
    const hovered = this.reactionEntry;
    if (!hovered || Date.now() - hovered.at > 15_000) return null;
    let node: Element | null = btn.parentElement;
    for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
      const buttons = [...node.querySelectorAll<HTMLElement>('button[aria-label]')].filter((b) => b.getBoundingClientRect().width > 0);
      if (buttons.length > MENU_ORDER.length) return null;
      if (buttons.length < MENU_ORDER.length || !buttons.includes(btn as HTMLElement)) continue;
      const like = this.likeButtonOf(hovered.entry)?.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      if (!like || box.bottom < like.top - 160 || box.top > like.bottom + 160) return null;
      return buttons;
    }
    return null;
  }

  /** Impara le etichette del menu nella lingua corrente (e le salva se sono cambiate). */
  private learnMenu(buttons: HTMLElement[]): void {
    const map = learnMenuLabels(buttons.map((b) => b.getAttribute('aria-label') ?? ''));
    if (!map) return;
    const same = Object.keys(map).length === Object.keys(this.learned).length && Object.entries(map).every(([k, v]) => this.learned[k] === v);
    if (same) return;
    this.learned = map;
    void reactionLabelsItem.setValue(map);
  }

  private likeButtonOf(entry: Entry): HTMLElement | null {
    return this.findAction(entry, 'react');
  }

  private trackReactionHover(e: PointerEvent): void {
    if (!(e.target instanceof Element)) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    const entry = this.entryForElement(btn);
    if (entry && btn === this.likeButtonOf(entry)) this.reactionEntry = { entry, at: Date.now() };
    else {
      // Il menu reazioni è comparso: se ne leggono le etichette, nella lingua in uso.
      const menu = this.reactionMenu(btn);
      if (menu) this.learnMenu(menu);
    }
  }

  /** Stato attuale del pulsante reazione: tipo, "nessuna" o sconosciuto. */
  private reactionState(entry: Entry): Reaction | 'none' | null {
    const btn = this.likeButtonOf(entry);
    if (!btn) return null;
    const label = (btn.getAttribute('aria-label') || '').trim();
    if (/nessuna reazione|no reaction/i.test(label)) return 'none';
    const fromLabel = this.reactionFromLabel(label.replace(/^stato pulsante reazione:?|^reaction button state:?/i, ''));
    if (fromLabel) return fromLabel;
    return btn.getAttribute('aria-pressed') === 'true' ? 'like' : btn.getAttribute('aria-pressed') === 'false' ? 'none' : null;
  }

  /**
   * Click su Consiglia o su una voce del menu reazioni: dopo un attimo si
   * legge lo stato del pulsante (sola lettura) e si registra la reazione,
   * oppure la si toglie se l'utente l'ha annullata.
   */
  private onReactionClick(e: MouseEvent): void {
    if (!this.enabled || !(e.target instanceof Element)) return;
    const btn = e.target.closest('button, [role="menuitem"], [role="button"]');
    if (!btn || this.isOwn(btn)) return;
    let entry = this.entryForElement(btn);
    const label = (btn.getAttribute('aria-label') || btn.textContent || '').trim();
    const isLike = entry ? btn === this.likeButtonOf(entry) : false;
    // Voce del menu reazioni (spesso fuori dalla card): la posizione nel menu dice quale reazione è, in ogni lingua.
    const menu = !isLike ? this.reactionMenu(btn) : null;
    if (menu) this.learnMenu(menu);
    const menuReaction = menu ? MENU_ORDER[menu.indexOf(btn as HTMLElement)]! : !isLike ? this.reactionFromLabel(label) : null;
    if (!isLike && !menuReaction) return;
    if (!isLike && label.length > 24) return; // evita falsi positivi su testi lunghi
    if (!entry && this.reactionEntry && Date.now() - this.reactionEntry.at < 15_000) entry = this.reactionEntry.entry;
    if (!entry) return;
    const target = entry;
    const check = (attempt: number) => {
      const state = this.reactionState(target);
      if (state === null && attempt < 3) {
        window.setTimeout(() => check(attempt + 1), 500);
        return;
      }
      const reaction = state === null ? (menuReaction ?? 'like') : state;
      if (reaction === 'none') void sendToBackground({ type: 'interaction:unreact', urn: target.urn });
      else void sendToBackground({ type: 'interaction:reaction', urn: target.urn, reaction });
    };
    window.setTimeout(() => check(0), 450);
  }

  // ------------------------------------------------------------ box commento

  private static readonly MIN_COMMENT = 12;

  private editorOf(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    return target.closest<HTMLElement>('[contenteditable="true"], [contenteditable=""], textarea, [role="textbox"]');
  }

  private editorText(editor: HTMLElement): string {
    return (editor instanceof HTMLTextAreaElement ? editor.value : editor.innerText).replace(/\u00a0/g, ' ').trim();
  }

  private entryForElement(el: Element): Entry | undefined {
    for (const entry of this.entries.values()) if (entry.card.contains(el)) return entry;
    return undefined;
  }

  private onComposerInput(e: Event): void {
    if (!this.enabled) return;
    const editor = this.editorOf(e.target);
    if (!editor || this.isOwn(editor)) return;
    const entry = this.entryForElement(editor);
    if (!entry) return;
    if (!entry.composer || entry.composer.editor !== editor) {
      entry.composer?.button?.remove();
      entry.composer = { editor, button: null, savedText: null, lastText: '' };
    }
    const text = this.editorText(editor);
    entry.composer.lastText = text || entry.composer.lastText;
    this.renderSaveButton(entry, text);
  }

  private isOwn(el: Element): boolean {
    return [...this.entries.values()].some((e) => e.host.contains(el));
  }

  /** Pulsante in alto a destra del box commento, visibile mentre c'è un testo scritto a mano. */
  private renderSaveButton(entry: Entry, text: string): void {
    const c = entry.composer!;
    const visible = text.length >= BadgeManager.MIN_COMMENT;
    if (!visible) {
      if (c.button && c.savedText === null) {
        const b = c.button;
        b.classList.add('out');
        window.setTimeout(() => this.floating?.remove(b), 250);
        c.button = null;
      }
      return;
    }
    if (!c.button) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'save';
      b.addEventListener('click', () => {
        const value = this.editorText(c.editor);
        if (value.length < BadgeManager.MIN_COMMENT) return;
        void sendToBackground({ type: 'answer:save', urn: entry.urn, text: value });
        c.savedText = value;
        this.paintSaveButton(entry);
      });
      c.button = b;
      // Ancorato al box visibile del commento: segue il box quando cresce o si sposta.
      this.floating?.add(b, {
        anchor: this.composerBox(entry),
        place: (el, r, view) => {
          const sub = this.submitFor(entry);
          const sr = sub?.getBoundingClientRect();
          if (sub && sr && sr.width > 0) {
            // Stessa riga e altezza di «Commenta», subito a sinistra, in stile secondario con il suo colore.
            if (!el.classList.contains('inline')) {
              const cs = getComputedStyle(sub);
              el.classList.add('inline');
              el.style.setProperty('--acc', cs.backgroundColor);
              el.style.setProperty('--acc-text', cs.color);
              el.style.fontSize = cs.fontSize;
            }
            el.style.height = `${Math.round(sr.height)}px`;
            el.style.top = `${Math.round(sr.top)}px`;
            el.style.left = `${Math.round(sr.left - el.offsetWidth - 8)}px`;
            return;
          }
          el.classList.remove('inline');
          el.style.height = '';
          el.style.top = `${Math.round(Math.max(view.top + 4, r.top - 14))}px`;
          el.style.left = `${Math.round(r.right - el.offsetWidth - 12)}px`;
        },
        onRemove: () => {
          if (c.button === b) c.button = null;
        },
      });
    }
    // Se il testo cambia dopo il salvataggio si può salvare la nuova versione.
    if (c.savedText !== null && c.savedText !== text) c.savedText = null;
    this.paintSaveButton(entry);
  }

  private paintSaveButton(entry: Entry): void {
    const c = entry.composer!;
    const b = c.button;
    if (!b) return;
    const saved = c.savedText !== null;
    b.classList.toggle('saved', saved);
    b.replaceChildren();
    const ico = document.createElement('span');
    ico.className = 'ico';
    ico.textContent = saved ? '✓' : '★';
    const label = document.createElement('span');
    label.textContent = saved ? t('content.composer.saved') : t('content.composer.save');
    b.append(ico, label);
    b.title = saved ? t('content.composer.savedTitle') : t('content.composer.saveTitle');
  }

  /**
   * Riga sotto la bozza: «Traduci nella lingua del post», oppure «Tradotta in X · Mostra originale».
   * La traduzione diventa la bozza attiva (anche nel pannello e per «Copia»).
   */
  private translateRow(entry: Entry, s: PostBadgeStatus, draftEl: HTMLElement): HTMLElement {
    const row = el('div', 'tr');
    const paint = () => {
      row.replaceChildren();
      row.classList.remove('err');
      if (s.translatedTo) {
        row.append(el('span', 'tr-note', t('content.pop.translation.translated', { language: s.translatedTo })));
        const back = el('button', 'tr-btn', t('content.pop.translation.original'));
        back.addEventListener('click', () => void run(true, back));
        row.append(back);
      } else {
        const go = el('button', 'tr-btn', t('content.pop.translation.translate'));
        go.insertAdjacentHTML('afterbegin', GLOBE_SVG);
        go.addEventListener('click', () => void run(false, go));
        row.append(go);
      }
    };
    const run = async (revert: boolean, btn: HTMLElement) => {
      btn.setAttribute('disabled', '');
      if (!revert) btn.textContent = t('content.pop.translation.translating');
      const res = (await sendToBackground({ type: 'draft:translate', urn: entry.urn, revert }).catch((e: unknown) => ({ ok: false, error: String(e) }))) as
        | { ok: boolean; text?: string; language?: string; same?: boolean; error?: string }
        | undefined;
      if (!res?.ok) {
        paint();
        row.classList.add('err');
        row.append(el('span', 'tr-note', t('content.pop.translation.failed', { error: res?.error ?? '—' })));
        return;
      }
      if (res.same) {
        paint();
        row.append(el('span', 'tr-note', t('content.pop.translation.same', { language: res.language ?? '' })));
        return;
      }
      s.draft = res.text ?? s.draft;
      s.translatedTo = revert ? null : (res.language ?? null);
      if (entry.status) entry.status = { ...entry.status, draft: s.draft, translatedTo: s.translatedTo };
      draftEl.textContent = s.draft ?? '';
      draftEl.classList.remove('flash');
      void draftEl.offsetWidth;
      draftEl.classList.add('flash');
      paint();
    };
    paint();
    return row;
  }

  /** Pulsante di invio del box (cercato al massimo ogni 400 ms, poi in cache finché resta nel DOM). */
  private submitFor(entry: Entry): HTMLElement | null {
    const c = entry.composer;
    if (!c) return null;
    const now = performance.now();
    if (c.submit?.isConnected) return c.submit;
    if (c.submitCheckedAt && now - c.submitCheckedAt < 400) return null;
    c.submitCheckedAt = now;
    const box = this.composerBox(entry);
    const br = box.getBoundingClientRect();
    const scope = box.parentElement?.parentElement ?? box;
    c.submit =
      [...scope.querySelectorAll<HTMLElement>('button')].find((b) => {
        if (this.isOwn(b)) return false;
        if (!SUBMIT_RE.test((b.getAttribute('aria-label') || b.textContent || '').trim())) return false;
        const r = b.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        return r.width > 0 && r.left >= br.left - 8 && r.right <= br.right + 8 && cy >= br.top && cy <= br.bottom + 48;
      }) ?? null;
    return c.submit;
  }

  /** Il box visibile è spesso un contenitore attorno all'editor: si risale finché ha un bordo arrotondato. */
  private composerBox(entry: Entry): HTMLElement {
    let box: HTMLElement = entry.composer!.editor;
    for (let el: HTMLElement | null = box, i = 0; el && i < 6 && entry.card.contains(el); el = el.parentElement, i++) {
      const style = getComputedStyle(el);
      if (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderRadius) > 0) {
        box = el;
        break;
      }
    }
    return box;
  }

  /**
   * Commento pubblicato con il pulsante di LinkedIn ("Commenta", "Rispondi"):
   * il testo finisce tra le risposte usate, senza bisogno di copiarlo dal pannello.
   */
  private onComposerSubmit(e: MouseEvent): void {
    if (!this.enabled || !(e.target instanceof Element)) return;
    const button = e.target.closest('button');
    if (!button || this.isOwn(button)) return;
    const label = (button.getAttribute('aria-label') || button.textContent || '').trim();
    if (!SUBMIT_RE.test(label)) return;
    const entry = this.entryForElement(button);
    const c = entry?.composer;
    if (!entry || !c) return;
    // Solo il pulsante di invio del box (dentro o subito sotto), non "Commenta" della barra azioni.
    const box = this.composerBox(entry).getBoundingClientRect();
    const br = button.getBoundingClientRect();
    const cx = br.left + br.width / 2;
    const cy = br.top + br.height / 2;
    if (cx < box.left - 8 || cx > box.right + 8 || cy < box.top - 8 || cy > box.bottom + 48) return;
    const text = this.editorText(c.editor) || c.lastText;
    if (text.length < BadgeManager.MIN_COMMENT) return;
    // Risposta a un commento in anteprima: il background la confronta con la risposta consigliata da Tandem.
    const commentUrn = commentUrnFromKey(c.editor.closest('[componentkey^="replaceableComment"]')?.getAttribute('componentkey')) ?? undefined;
    void sendToBackground({ type: 'answer:used', urn: entry.urn, text, via: 'linkedin', commentUrn });
    if (c.button) this.floating?.remove(c.button);
    entry.composer = null;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = t('content.composer.toast');
    // Il box commento può sparire dopo l'invio: la conferma si ancora alla card, nella stessa posizione.
    const card = entry.card.getBoundingClientRect();
    const r = button.getBoundingClientRect();
    const dy = r.top - card.top - 44;
    const dRight = card.right - r.right;
    this.floating?.add(toast, {
      anchor: entry.card,
      place: (el, cr) => {
        el.style.top = `${Math.round(cr.top + dy)}px`;
        el.style.left = `${Math.round(cr.right - dRight - el.offsetWidth)}px`;
      },
    });
    window.setTimeout(() => this.floating?.remove(toast), 2700);
  }

  stop(): void {
    this.revealer?.disconnect();
    this.revealer = null;
    this.unwatch.forEach((u) => u());
    this.unwatch = [];
    clearTimeout(this.refreshTimer);
    this.clear();
    this.floating?.destroy();
    this.floating = null;
  }

  /** Collega un badge alla card di un post appena catturato. */
  attach(card: Element, post: RawPost): void {
    if (!this.enabled) return;
    const existing = this.entries.get(post.urn);
    if (existing) {
      if (existing.card !== card || !existing.host.isConnected) this.mount(existing, card);
      return;
    }
    const host = document.createElement('div');
    // Ancora a dimensione zero: il badge è posizionato in assoluto rispetto a lei, senza cambiare gli stili della card.
    host.style.cssText = 'position:relative!important;display:block!important;width:100%!important;height:0!important;margin:0!important;padding:0!important;border:0!important;z-index:3!important;';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const wrap = document.createElement('div');
    // In attesa (nascosto, animazioni ferme) finché la card non entra in vista.
    wrap.className = this.dark ? 'wrap wait li-dark' : 'wrap wait';
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'pill s-collected';
    // Il popover vive nel livello flottante (fuori dalla card), non qui.
    const pop = document.createElement('div');
    pop.className = 'pop';
    const companions = document.createElement('span');
    companions.className = 'companions';
    wrap.append(companions, pill);
    // Anello sull'avatar dell'autore: il post è agganciato (colore = relazione).
    const avRing = document.createElement('span');
    avRing.className = this.dark ? 'av-ring li-dark' : 'av-ring';
    avRing.setAttribute('aria-hidden', 'true');
    root.append(style, wrap, avRing);

    // Nessun evento del badge deve arrivare alla card (che aprirebbe il post).
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }
    pill.addEventListener('click', () => this.togglePop(entry));

    const entry: Entry = { composer: null, wrap, companions, ring: null, coach: null, coachTimer: undefined, coachShown: false, urn: post.urn, token: cardToken(card), post, card, host, pill, pop, status: null, drawn: '', celebrated: false, phase: null, phaseSince: 0, phaseQueue: [], phaseTimer: undefined, avatar: null, avRing, revealed: false };
    this.entries.set(post.urn, entry);
    if (entry.token) this.byToken.set(entry.token, post.urn);
    this.mount(entry, card);
    this.draw(entry);
    this.scheduleRefresh(150);
  }

  /** LinkedIn può ricreare la card (stesso post, nuovo elemento): il badge la segue. */
  reattach(card: Element): void {
    const token = cardToken(card);
    const urn = token ? this.byToken.get(token) : undefined;
    const entry = urn ? this.entries.get(urn) : undefined;
    if (entry && (entry.card !== card || !entry.host.isConnected)) this.mount(entry, card);
  }

  private mount(entry: Entry, card: Element): void {
    if (entry.card !== card) this.revealer?.unobserve(entry.card);
    entry.card = card;
    this.byCard.set(card, entry);
    if (!entry.revealed) this.revealer?.observe(card);
    if (entry.host.parentElement !== card) card.prepend(entry.host);
    requestAnimationFrame(() => this.place(entry));
  }

  /**
   * Allinea il badge al menu "…" della card: stessa riga, poco a sinistra.
   * Il menu è il pulsante più a sinistra tra quelli in alto a destra della
   * card (indipendente dalla lingua dell'interfaccia).
   */
  private place(entry: Entry): void {
    this.placeRing(entry);
    const card = entry.card.getBoundingClientRect();
    const origin = entry.host.getBoundingClientRect();
    if (!card.width) return;
    const corner = [...entry.card.querySelectorAll('button')].filter((b) => {
      if (entry.host.contains(b)) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.width < 64 && r.top - card.top < 72 && card.right - r.right < 140;
    });
    if (!corner.length) return; // resta la posizione di default del CSS
    const menu = corner.reduce((a, b) => (a.getBoundingClientRect().left <= b.getBoundingClientRect().left ? a : b));
    const r = menu.getBoundingClientRect();
    const midY = r.top + r.height / 2;
    // Altri controlli sulla stessa riga a sinistra del menu ("Segui", "Collegati"…): il badge va prima di loro.
    const rowLeft = [...entry.card.querySelectorAll<HTMLElement>('button, a')]
      .filter((el) => {
        if (entry.host.contains(el) || el.closest('[componentkey^="replaceableComment"]')) return false;
        const b = el.getBoundingClientRect();
        return b.width > 0 && Math.abs(b.top + b.height / 2 - midY) < 18 && b.right <= r.left + 1 && b.left > card.left + card.width * 0.5;
      })
      .reduce((min, el) => Math.min(min, el.getBoundingClientRect().left), r.left);
    const PILL_H = 26;
    const GAP = 6;
    entry.wrap.style.top = `${Math.round(midY - PILL_H / 2 - origin.top)}px`;
    entry.wrap.style.right = `${Math.round(origin.right - rowLeft + GAP)}px`;
  }

  private clear(): void {
    this.closePop();
    this.closeBar();
    for (const e of this.entries.values()) {
      this.hideCoach(e, false);
      if (e.composer?.button) this.floating?.remove(e.composer.button);
      this.revealer?.unobserve(e.card);
      e.host.remove();
    }
    this.entries.clear();
    this.byToken.clear();
  }

  private scheduleRefresh(delay = 400): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => void this.refresh(), delay);
  }

  private async refresh(): Promise<void> {
    const urns = [...this.entries.keys()];
    if (!urns.length) return;
    let statuses: PostBadgeStatus[] = [];
    try {
      statuses = ((await sendToBackground({ type: 'posts:status', urns })) as PostBadgeStatus[]) ?? [];
    } catch {
      return; // estensione ricaricata: il content script verrà sostituito
    }
    for (const s of statuses) {
      const entry = this.entries.get(s.urn);
      if (!entry) continue;
      entry.status = s;
      this.draw(entry);
    }
  }

  private redrawAll(force = false): void {
    for (const e of this.entries.values()) {
      if (force) e.drawn = '';
      this.draw(e);
    }
  }

  private relation(entry: Entry): Relationship {
    if (manualRelation(entry.post, this.relations) === 'none') return 'other';
    const tag = classifyAuthor(entry.post, this.relations);
    if (tag) return tag.kind;
    const a = entry.status?.audience;
    return a === 'lead' || a === 'colleague' || a === 'competitor' ? a : 'other';
  }

  /** Accoda una fase (se diversa dall'ultima) e fa avanzare la sequenza. */
  private pushPhase(entry: Entry, phase: Phase): void {
    const last = entry.phaseQueue.at(-1) ?? entry.phase;
    if (last === phase) return;
    entry.phaseQueue.push(phase);
    this.pumpPhase(entry);
  }

  /**
   * Avanza le fasi rispettando la durata minima. Quando l'analisi è finita e non
   * restano fasi, si mostra il risultato.
   */
  private pumpPhase(entry: Entry): void {
    clearTimeout(entry.phaseTimer);
    const now = performance.now();
    const elapsed = now - entry.phaseSince;
    const pending = entry.status?.state === 'pending';
    if (entry.phase && elapsed < PHASE_MIN_MS && (entry.phaseQueue.length || !pending)) {
      entry.phaseTimer = window.setTimeout(() => this.pumpPhase(entry), PHASE_MIN_MS - elapsed);
      return;
    }
    if (entry.phaseQueue.length) {
      entry.phase = entry.phaseQueue.shift()!;
      entry.phaseSince = now;
    } else if (!pending) {
      entry.phase = null;
    }
    this.draw(entry);
    if (entry.phaseQueue.length || (entry.phase && !pending)) entry.phaseTimer = window.setTimeout(() => this.pumpPhase(entry), PHASE_MIN_MS);
  }

  private draw(entry: Entry): void {
    this.paintRing(entry);
    const s = entry.status;
    // Prima apertura durante un'analisi: la fase arriva con lo stato.
    if (s?.state === 'pending' && s.phase && !entry.phase && !entry.phaseQueue.length) {
      entry.phase = s.phase;
      entry.phaseSince = performance.now();
    }
    // Analisi finita ma fasi ancora da mostrare: il risultato aspetta il suo turno.
    if (s && s.state !== 'pending' && entry.phase) {
      this.drawPhase(entry, entry.phase);
      this.pumpPhase(entry);
      return;
    }
    if (s?.state === 'pending' && !s.paused) {
      this.drawPhase(entry, entry.phase ?? 'queued');
      return;
    }
    const state = !s
      ? 'collected'
      : s.userState === 'done'
        ? 'done'
        : s.userState === 'dismissed'
          ? 'dismissed'
          : s.state === 'analyzed'
            ? (s.action ?? 'skip')
            : s.state === 'pending' && s.paused
              ? 'paused'
              : s.state;
    const relation = this.relation(entry);
    const key = `${state}|${s?.relevance ?? ''}|${relation}|${s?.reaction ?? ''}`;
    if (key === entry.drawn) return;
    const changed = entry.drawn !== '';
    const previousState = entry.drawn.split('|')[0];
    entry.drawn = key;
    const analyzed = state === 'comment' || state === 'repost' || state === 'react';

    let label: string;
    switch (state) {
      case 'collected':
        label = t('content.pill.collected');
        break;
      case 'pending':
        label = t('content.pill.pending');
        break;
      case 'paused':
        label = t('content.pill.paused');
        break;
      case 'comment':
        label = t('content.pill.comment');
        break;
      case 'repost':
        label = t('content.pill.repost');
        break;
      case 'react': {
        const rk = s?.reaction && REACTION_EMOJI[s.reaction] ? s.reaction : 'like';
        label = `${REACTION_EMOJI[rk]} ${t(`common.reaction.${rk}`)}`;
        break;
      }
      case 'skip':
        label = t('content.pill.skip');
        break;
      case 'filtered':
        label = t('content.pill.filtered');
        break;
      case 'error':
        label = t('content.pill.error');
        break;
      case 'done':
        label = t('content.pill.done');
        break;
      default:
        label = t('content.pill.dismissed');
    }

    const pill = entry.pill;
    // Raccolto e filtrato sono discreti: solo icona, il testo compare al passaggio del mouse.
    pill.className = `pill s-${state}${state === 'react' ? ` r-${s?.reaction ?? 'like'}` : ''}${state === 'collected' || state === 'filtered' ? ' compact' : ''}`;
    pill.replaceChildren();
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.innerHTML = MARK_SVG; // costante nostra, nessun dato esterno
    pill.append(mark);
    // Relazione e segnale lead come piccoli indicatori dentro il badge (il dettaglio è nel popover):
    // niente etichette accanto, che coprirebbero la riga di contesto del post.
    if (relation !== 'other') {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = RELATION_COLOR[relation];
      dot.title = RELATIONSHIP_LABELS[relation];
      pill.append(dot);
    }
    if (analyzed && s?.leadSignal) {
      const sig = document.createElement('span');
      sig.className = 'sig';
      sig.innerHTML = SIGNAL_SVG; // costante nostra
      sig.title = t('content.pop.leadSignal', { signal: s.leadSignal });
      pill.append(sig);
    }
    const text = document.createElement('span');
    text.className = 'label';
    text.textContent = label;
    pill.append(text);
    if (s?.relevance != null && ['comment', 'repost', 'react'].includes(state)) {
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = String(s.relevance);
      pill.append(score);
    }
    pill.setAttribute('aria-label', t('content.pill.aria', { label }));
    pill.title =
      relation !== 'other' ? t('content.pill.titleRelation', { label, relation: RELATIONSHIP_LABELS[relation] }) : t('content.pill.title', { label });

    if (changed) {
      pill.classList.remove('bump');
      void pill.offsetWidth;
      pill.classList.add('bump');
    }
    if (!entry.celebrated && (s?.relevance ?? 0) >= 80 && ['comment', 'repost'].includes(state)) {
      entry.celebrated = true;
      this.burst(pill);
    }
    this.drawCompanions(entry, analyzed, relation);
    // La guida compare quando l'analisi arriva mentre l'utente è sul feed (non a ogni ricarica).
    if (analyzed && !entry.coachShown && (previousState === 'pending' || previousState === 'collected')) {
      window.setTimeout(() => this.showCoach(entry), 700);
    }
    if (this.openPop === entry) this.fillPop(entry);
  }

  /** Badge durante l'analisi: in coda, poi una fase alla volta con il suo glifo animato. */
  private drawPhase(entry: Entry, phase: Phase | 'queued'): void {
    const relation = this.relation(entry);
    const key = `phase:${phase}|${relation}`;
    if (key === entry.drawn) return;
    const changed = entry.drawn !== '';
    entry.drawn = key;
    const label = t(`content.pill.phase.${phase}`);
    const pill = entry.pill;
    pill.className = `pill ${phase === 'queued' ? 's-queued' : `s-pending ph-${phase}`}`;
    pill.replaceChildren();
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.innerHTML = PHASE_GLYPH[phase] || MARK_SVG; // costanti nostre
    pill.append(mark);
    if (relation !== 'other') {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = RELATION_COLOR[relation];
      dot.title = RELATIONSHIP_LABELS[relation];
      pill.append(dot);
    }
    const text = document.createElement('span');
    text.className = 'label';
    text.textContent = label;
    pill.append(text);
    pill.setAttribute('aria-label', t('content.pill.aria', { label }));
    pill.title = t(`content.pill.phaseHint.${phase}`);
    if (changed) {
      pill.classList.remove('bump');
      void pill.offsetWidth;
      pill.classList.add('bump');
    }
    this.drawCompanions(entry, false, relation);
    if (this.openPop === entry) this.fillPop(entry);
  }

  /** Le etichette accanto al badge non ci sono più (coprivano la riga di contesto): relazione e segnale stanno nel badge. */
  private drawCompanions(entry: Entry, _analyzed: boolean, _relation: Relationship): void {
    entry.companions.replaceChildren();
  }

  // ------------------------------------------------------------ avatar

  /** Allinea l'anello all'avatar dell'autore (stessa ancora del badge: nessuno stile della pagina toccato). */
  private placeRing(entry: Entry): void {
    const avatar = findAvatar(entry.card, entry.post, entry.host);
    if (entry.avatar !== avatar) {
      if (entry.avatar) this.byAvatar.delete(entry.avatar);
      if (avatar) this.byAvatar.set(avatar, entry);
      entry.avatar = avatar;
    }
    // La foto (figure) dà la forma esatta; il link può essere più largo o inline.
    const r = (avatar?.querySelector('figure') ?? avatar)?.getBoundingClientRect();
    if (!avatar || !r?.width) {
      entry.avRing.classList.remove('on');
      return;
    }
    const o = entry.host.getBoundingClientRect();
    const OFF = 4; // 2px di spazio + 2px di bordo
    const ring = entry.avRing;
    ring.style.left = `${Math.round(r.left - o.left - OFF)}px`;
    ring.style.top = `${Math.round(r.top - o.top - OFF)}px`;
    ring.style.width = `${Math.round(r.width + OFF * 2)}px`;
    ring.style.height = `${Math.round(r.height + OFF * 2)}px`;
    ring.style.borderRadius = avatarRadius(avatar, r.width, OFF);
    this.paintRing(entry);
    if (entry.revealed && !ring.classList.contains('on')) requestAnimationFrame(() => ring.classList.add('on'));
  }

  /** La card è entrata in vista: badge e anello compaiono con la loro animazione. */
  private reveal(entry: Entry): void {
    if (entry.revealed) return;
    entry.revealed = true;
    this.revealer?.unobserve(entry.card);
    entry.wrap.classList.remove('wait');
    if (entry.avatar) requestAnimationFrame(() => entry.avRing.classList.add('on'));
    else this.place(entry);
    if (entry.burstPending) window.setTimeout(() => this.ringBurst(entry), 450);
  }

  /**
   * Coriandoli dall'anello dell'avatar: piccole particelle che escono dal
   * bordo, si allontanano di poco e sfumano subito. Per i cambi che contano
   * (segnale lead, relazione riconosciuta), una volta sola.
   */
  private ringBurst(entry: Entry): void {
    entry.burstPending = false;
    const ring = entry.avRing;
    if (!entry.revealed) {
      entry.burstPending = true;
      return;
    }
    if (!ring.classList.contains('on') || !ring.offsetWidth || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const burst = document.createElement('span');
    burst.className = 'av-burst';
    burst.setAttribute('aria-hidden', 'true');
    for (const p of ['left', 'top', 'width', 'height', 'borderRadius'] as const) burst.style[p] = ring.style[p];
    burst.style.setProperty('--rc', getComputedStyle(ring).getPropertyValue('--rc').trim() || '#0a66c2');
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = 12 + Math.random() * 12;
      const c = document.createElement('i');
      c.className = i % 3 === 0 ? 'cf rect' : 'cf';
      c.style.setProperty('--x', `${50 + Math.cos(a) * 50}%`);
      c.style.setProperty('--y', `${50 + Math.sin(a) * 50}%`);
      c.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
      c.style.setProperty('--dy', `${Math.sin(a) * dist}px`);
      c.style.setProperty('--r', `${Math.round((Math.random() - 0.5) * 220)}deg`);
      c.style.setProperty('--d', `${Math.round(Math.random() * 70)}ms`);
      c.style.setProperty('--c', i % 4 === 1 ? '#f59e0b' : i % 4 === 3 ? '#fbbf24' : 'var(--rc)');
      burst.append(c);
    }
    ring.after(burst);
    ring.classList.remove('pulse');
    void ring.offsetWidth;
    ring.classList.add('pulse');
    window.setTimeout(() => burst.remove(), 1100);
  }

  private paintRing(entry: Entry): void {
    const ring = entry.avRing;
    const relation = this.relation(entry);
    // Prefisso rel-: «.lead» è già il riquadro del segnale nel popover (sfondo e padding coprivano la foto).
    for (const k of ['lead', 'colleague', 'competitor', 'watch']) ring.classList.toggle(`rel-${k}`, relation === k);
    ring.classList.toggle('manual', !!manualRelation(entry.post, this.relations));
    // Il primo stato arrivato dal background è il punto di partenza (pagina appena aperta, post già
    // analizzati): i coriandoli solo per ciò che cambia dopo, mentre l'utente guarda.
    if (!entry.status) return;
    const signal = !!(entry.status?.state === 'analyzed' && entry.status.leadSignal);
    const state = `${relation}|${signal}`;
    const prev = entry.ringState;
    entry.ringState = state;
    if (prev === undefined || prev === state) return;
    const [prevRel, prevSig] = prev.split('|');
    if ((signal && prevSig !== 'true') || (relation !== 'other' && relation !== prevRel)) this.ringBurst(entry);
  }

  private onAvatarHover(e: PointerEvent): void {
    if (!this.enabled || e.pointerType === 'touch') return;
    // Sopra i nostri elementi flottanti la toolbar gestisce da sé entrata e uscita.
    if (this.floating?.contains(e.target, e.composedPath())) return;
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    const entry = a ? this.byAvatar.get(a) : undefined;
    if (entry && entry.avatar === a) {
      this.cancelBarClose();
      if (this.bar?.entry === entry) return;
      clearTimeout(this.barOpenTimer);
      this.barOpenTimer = window.setTimeout(() => this.openBar(entry), this.bar ? 60 : 320);
    } else {
      clearTimeout(this.barOpenTimer);
      this.scheduleBarClose();
    }
  }

  private cancelBarClose(): void {
    clearTimeout(this.barCloseTimer);
    this.barCloseTimer = undefined;
  }

  private scheduleBarClose(): void {
    if (!this.bar || this.barCloseTimer) return;
    this.barCloseTimer = window.setTimeout(() => {
      this.barCloseTimer = undefined;
      this.closeBar();
    }, 380);
  }

  private closeBar(): void {
    clearTimeout(this.barOpenTimer);
    this.cancelBarClose();
    const bar = this.bar;
    if (!bar) return;
    this.bar = null;
    bar.el.classList.add('out');
    window.setTimeout(() => this.floating?.remove(bar.el), 140);
  }

  private openBar(entry: Entry): void {
    if (this.bar) this.floating?.remove(this.bar.el);
    this.bar = null;
    const avatar = entry.avatar;
    if (!avatar?.isConnected || !this.floating) return;
    const el = document.createElement('div');
    el.className = this.dark ? 'pbar li-dark' : 'pbar';
    el.setAttribute('role', 'toolbar');
    el.setAttribute('aria-label', t('content.person.aria', { name: entry.post.authorName }));
    el.addEventListener('pointerenter', () => this.cancelBarClose());
    el.addEventListener('pointerleave', () => this.scheduleBarClose());
    this.bar = { el, entry };
    this.fillBar();
    this.floating.add(el, {
      anchor: avatar.querySelector('figure') ?? avatar,
      place: (node, r, view) => {
        const GAP = 8;
        let top = r.top - node.offsetHeight - GAP;
        const below = top < view.top + 4;
        if (below) top = r.bottom + GAP;
        node.classList.toggle('below', below);
        node.style.top = `${Math.round(top)}px`;
        node.style.left = `${Math.round(Math.max(8, Math.min(r.left - 8, view.width - node.offsetWidth - 8)))}px`;
      },
      onRemove: () => {
        if (this.bar?.el === el) this.bar = null;
      },
    });
  }

  /** Contenuto della toolbar: nome, relazione attuale e scelte. */
  private fillBar(popKind?: string): void {
    const bar = this.bar;
    if (!bar) return;
    const { el, entry } = bar;
    const manual = manualRelation(entry.post, this.relations);
    const current = this.relation(entry);

    const head = document.createElement('div');
    head.className = 'pb-head';
    const mark = document.createElement('span');
    mark.className = 'pb-mark';
    mark.innerHTML = MARK_SVG; // costante nostra
    const name = document.createElement('span');
    name.className = 'pb-name';
    name.textContent = entry.post.authorName;
    const hint = document.createElement('span');
    hint.className = 'pb-hint';
    hint.textContent =
      manual && manual !== 'none' ? t('content.person.manual') : current !== 'other' ? t('content.person.auto') : t('content.person.hint');
    head.append(mark, name, hint);

    const chips = document.createElement('div');
    chips.className = 'pb-chips';
    const chip = (kind: PersonKind, label: string, pressed: boolean, auto: boolean, next: PersonKind | null) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pb-chip ${kind}${auto ? ' auto' : ''}${popKind === kind ? ' pop' : ''}`;
      b.setAttribute('aria-pressed', String(pressed));
      if (auto) b.title = t('content.person.autoTitle');
      const dot = document.createElement('i');
      const text = document.createElement('span');
      text.textContent = label;
      b.append(dot, text);
      b.addEventListener('click', () => this.tagPerson(entry, next, kind));
      chips.append(b);
    };
    for (const kind of ['lead', 'colleague', 'competitor', 'watch'] as const) {
      const pressed = current === kind;
      // Scelta già fatta a mano: un secondo clic la toglie (si torna alle regole).
      chip(kind, RELATIONSHIP_LABELS[kind], pressed, pressed && manual !== kind, manual === kind ? null : kind);
    }
    chip('none', t('content.person.none'), manual === 'none', false, manual === 'none' ? null : 'none');
    el.replaceChildren(head, chips);
  }

  /** Salva l'etichetta e aggiorna subito anelli e toolbar (la conferma arriva dal profilo salvato). */
  private tagPerson(entry: Entry, kind: PersonKind | null, clicked: string): void {
    const url = entry.post.authorUrl;
    const key = personKey(url);
    if (!url || !key) return;
    const people = { ...this.relations.people };
    if (kind) people[key] = { name: entry.post.authorName, kind, at: Date.now() };
    else delete people[key];
    this.relations = { ...this.relations, people };
    for (const e of this.entries.values()) if (personKey(e.post.authorUrl) === key) this.draw(e);
    this.fillBar(clicked);
    void sendToBackground({ type: 'person:tag', url, name: entry.post.authorName, kind }).catch(() => undefined);
  }

  // ------------------------------------------------------------ guida

  /** Pulsante di LinkedIn corrispondente all'azione (barra azioni della card, non dei commenti). */
  private findAction(entry: Entry, kind: CoachKind): HTMLElement | null {
    const patterns: Record<CoachKind, RegExp> = {
      react: /stato pulsante reazione|reaction button state|^consiglia$|^like$/i,
      comment: /^commenta$|^comment$/i,
      repost: /diffondi|repost|ricondividi/i,
    };
    const buttons = [...entry.card.querySelectorAll<HTMLElement>('button')].filter((b) => {
      if (b.closest('[componentkey^="replaceableComment"]')) return false;
      const label = (b.getAttribute('aria-label') || b.textContent || '').trim();
      return patterns[kind].test(label) && b.getBoundingClientRect().width > 0;
    });
    // La barra azioni della card è in fondo: si prende il pulsante più in basso.
    return buttons.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] ?? null;
  }

  private hideCoach(entry: Entry, animate = true): void {
    clearTimeout(entry.coachTimer);
    const coach = entry.coach;
    const ring = entry.ring;
    entry.coach = null;
    entry.ring = null;
    const drop = () => {
      if (coach) this.floating?.remove(coach);
      if (ring) this.floating?.remove(ring);
    };
    if (coach && animate) {
      coach.classList.add('out');
      window.setTimeout(drop, 250);
    } else {
      drop();
    }
  }

  /**
   * Riquadro con freccia che punta al pulsante da usare (Consiglia, Commenta,
   * Diffondi) e spiega cosa fare. Uno alla volta, si chiude da solo.
   */
  showCoach(entry: Entry): void {
    const s = entry.status;
    const kind = (s?.action === 'react' || s?.action === 'comment' || s?.action === 'repost' ? s.action : null) as CoachKind | null;
    if (!kind || !entry.host.isConnected) return;
    const target = this.findAction(entry, kind);
    if (!target) return;
    for (const e of this.entries.values()) if (e !== entry) this.hideCoach(e, false);
    this.hideCoach(entry, false);
    entry.coachShown = true;

    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };
    const rk = s?.reaction && REACTION_EMOJI[s.reaction] ? s.reaction : 'like';
    const rEmoji = REACTION_EMOJI[rk]!;
    const rLabel = t(`common.reaction.${rk}`);
    const likeLabel = t('common.reaction.like');
    const content: Record<CoachKind, { emoji: string; title: string; steps: string[] }> = {
      react: {
        emoji: rEmoji,
        title: t('content.coach.reactTitle', { reaction: rLabel }),
        steps:
          rk !== 'like'
            ? [t('content.coach.reactHover', { like: likeLabel }), t('content.coach.reactPick', { emoji: rEmoji, reaction: rLabel })]
            : [t('content.coach.reactClick', { like: likeLabel })],
      },
      comment: {
        emoji: '💬',
        title: t('content.coach.commentTitle'),
        steps: [t('content.coach.commentStep1'), t('content.coach.commentStep2'), t('content.coach.commentStep3')],
      },
      repost: {
        emoji: '🔁',
        title: t('content.coach.repostTitle'),
        steps: [t('content.coach.repostStep1'), t('content.coach.repostStep2'), t('content.coach.repostStep3')],
      },
    };
    const c = content[kind];

    const coach = el('div', 'coach');
    const head = el('div', 'head');
    const close = el('button', 'x', '✕');
    close.setAttribute('aria-label', t('content.coach.close'));
    close.addEventListener('click', () => this.hideCoach(entry));
    head.append(el('span', 'emoji', c.emoji), el('span', 'title', c.title), close);
    const ol = el('ol');
    for (const step of c.steps) ol.append(el('li', '', step));
    const actions = el('div', 'actions');
    if (kind !== 'react' && s?.draft) {
      const copy = el('button', 'cbtn primary', kind === 'comment' ? t('content.coach.copyDraft') : t('content.coach.copyText'));
      copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText(s.draft ?? '');
        void sendToBackground({ type: 'answer:used', urn: entry.urn, text: s.draft ?? '' });
        copy.textContent = t('content.coach.copied');
      });
      actions.append(copy);
    }
    const ok = el('button', 'cbtn', kind === 'react' ? t('content.coach.doneReact') : t('content.coach.doneOther'));
    ok.addEventListener('click', () => {
      if (kind === 'react') void sendToBackground({ type: 'posts:done', urns: [entry.urn] });
      this.hideCoach(entry);
    });
    actions.append(ok);
    coach.append(head, ol, actions);

    const ring = el('div', 'target-ring');
    entry.coach = coach;
    entry.ring = ring;
    // Entrambi seguono il pulsante a ogni frame (testo espanso, scroll, ridimensionamento).
    this.floating?.add(ring, {
      anchor: target,
      place: (n, r) => {
        n.style.left = `${r.left - 4}px`;
        n.style.top = `${r.top - 4}px`;
        n.style.width = `${r.width + 8}px`;
        n.style.height = `${r.height + 8}px`;
      },
    });
    this.floating?.add(coach, {
      anchor: target,
      place: (n, r, view) => {
        const w = n.offsetWidth;
        const h = n.offsetHeight;
        const centerX = r.left + r.width / 2;
        const left = Math.max(8, Math.min(centerX - 32, view.width - w - 8));
        // Sopra il pulsante se c'è spazio, altrimenti sotto (freccia invertita).
        const below = r.top - h - 14 < view.top + 8;
        n.classList.toggle('below', below);
        n.style.left = `${Math.round(left)}px`;
        n.style.top = `${Math.round(below ? r.bottom + 14 : r.top - h - 14)}px`;
        n.style.setProperty('--ax', `${centerX - left}px`);
        n.style.setProperty('--ox', `${centerX - left}px`);
      },
      onRemove: () => {
        if (entry.coach === coach) entry.coach = null;
      },
    });

    // Quando l'utente usa il pulsante di LinkedIn la guida ha finito il suo lavoro.
    target.addEventListener(
      'click',
      () => {
        if (kind === 'react') void sendToBackground({ type: 'posts:done', urns: [entry.urn] });
        this.hideCoach(entry);
      },
      { once: true },
    );
    entry.coachTimer = window.setTimeout(() => this.hideCoach(entry), 20_000);
  }

  private burst(pill: HTMLElement): void {
    const burst = document.createElement('span');
    burst.className = 'burst';
    for (let i = 0; i < 10; i++) {
      const dot = document.createElement('i');
      const angle = (i / 10) * Math.PI * 2;
      const dist = 22 + Math.random() * 14;
      dot.style.setProperty('--x', `${Math.cos(angle) * dist}px`);
      dot.style.setProperty('--y', `${Math.sin(angle) * dist}px`);
      dot.style.setProperty('--k', BURST_COLORS[i % BURST_COLORS.length]!);
      burst.append(dot);
    }
    pill.append(burst);
    setTimeout(() => burst.remove(), 1000);
  }

  private togglePop(entry: Entry): void {
    const wasOpen = this.openPop === entry;
    this.closePop();
    if (wasOpen) return;
    this.openPop = entry;
    this.fillPop(entry);
    this.floating?.add(entry.pop, {
      anchor: entry.pill,
      place: (el, r, view) => {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        // Allineato a destra della chip, dentro la finestra; sotto se c'è spazio, altrimenti sopra.
        const left = Math.max(8, Math.min(r.right - w, view.width - w - 8));
        const above = r.bottom + 10 + h > view.height - 8 && r.top - 10 - h > view.top;
        el.classList.toggle('above', above);
        el.style.left = `${Math.round(left)}px`;
        el.style.top = `${Math.round(above ? r.top - 10 - h : r.bottom + 10)}px`;
        el.style.setProperty('--ar', `${Math.round(r.left + r.width / 2 - left)}px`);
      },
      onRemove: () => {
        if (this.openPop === entry) this.openPop = null;
      },
    });
  }

  private closePop(): void {
    const entry = this.openPop;
    if (!entry) return;
    this.openPop = null;
    this.floating?.remove(entry.pop);
  }

  /** Contenuto del popover: solo testo (textContent), mai HTML dai post o dal modello. */
  private fillPop(entry: Entry): void {
    const s = entry.status;
    const pop = entry.pop;
    pop.replaceChildren();
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };
    const relation = this.relation(entry);
    const title = el('h4', '', entry.post.authorName);
    if (relation !== 'other') {
      const tag = el('span', 'tag', RELATIONSHIP_LABELS[relation]);
      tag.style.background = `${RELATION_COLOR[relation]}33`;
      title.append(tag);
    }
    pop.append(title);

    const row = el('div', 'row');
    const close = el('button', 'btn', t('content.pop.close'));
    close.addEventListener('click', () => this.closePop());

    if (!s || s.state === 'collected' || s.state === 'filtered' || s.state === 'error' || (s.state === 'analyzed' && s.action === 'skip')) {
      pop.append(
        el(
          'p',
          '',
          !s || s.state === 'collected'
            ? t('content.pop.collected')
            : s.state === 'error'
              ? t('content.pop.error', { reason: s.reason ?? t('content.pop.errorUnknown') })
              : (s.reason ?? t('content.pop.skipDefault')),
        ),
      );
      const analyze = el('button', 'btn primary', s?.state === 'analyzed' ? t('content.pop.reanalyze') : t('content.pop.analyze'));
      analyze.addEventListener('click', () => {
        void sendToBackground({ type: 'posts:analyze', urns: [entry.urn] });
        entry.status = { ...(s ?? { urn: entry.urn, userState: 'open' }), state: 'pending' } as PostBadgeStatus;
        this.draw(entry);
        this.closePop();
      });
      row.append(close, analyze);
    } else if (s.state === 'pending' && s.paused) {
      pop.append(el('p', '', t('content.pop.paused', { reason: s.pauseReason ?? t('content.pop.pausedDefault') })));
      const retry = el('button', 'btn primary', t('content.pop.retry'));
      retry.addEventListener('click', () => {
        void sendToBackground({ type: 'queue:unblock' });
        entry.status = { ...s, paused: false };
        this.draw(entry);
        this.closePop();
      });
      row.append(close, retry);
    } else if (s.state === 'pending') {
      pop.append(el('p', '', t('content.pop.pending')));
      row.append(close);
    } else {
      if (s.reason) pop.append(el('p', '', s.reason));
      if (s.leadSignal) pop.append(el('div', 'lead', t('content.pop.leadSignal', { signal: s.leadSignal })));
      if (s.draft) {
        const draftEl = el('div', 'draft', s.draft);
        pop.append(draftEl, this.translateRow(entry, s, draftEl));
      }
      const how = el('button', 'btn secondary', t('content.pop.how'));
      how.addEventListener('click', () => {
        this.closePop();
        this.showCoach(entry);
      });
      if (s.draft) {
        const copy = el('button', 'btn primary', t('content.pop.copy'));
        copy.addEventListener('click', async () => {
          await navigator.clipboard.writeText(s.draft ?? '');
          void sendToBackground({ type: 'answer:used', urn: entry.urn, text: s.draft ?? '' });
          copy.textContent = t('content.pop.copied');
          setTimeout(() => (copy.textContent = t('content.pop.copy')), 1400);
        });
        row.append(close, how, copy);
      } else {
        row.append(close, how);
      }
    }
    pop.append(row);
  }
}
