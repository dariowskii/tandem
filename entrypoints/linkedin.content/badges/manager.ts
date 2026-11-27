import type { PostBadgeStatus } from '@/lib/messaging';
import { sendToBackground } from '@/lib/messaging';
import { normalizeProfile, type Relations } from '@/lib/profiles';
import { classifyAuthor, RELATIONSHIP_LABELS, type Relationship } from '@/lib/relationships';
import { dbVersionItem, profilesItem, settingsItem } from '@/lib/settings';
import type { RawPost } from '@/lib/types';
import { cardToken } from '../extract';
import { BADGE_CSS, MARK_SVG } from './styles';

const REACTION_EMOJI: Record<string, [string, string]> = {
  like: ['👍', 'Consiglia'],
  celebrate: ['👏', 'Celebra'],
  support: ['🤝', 'Supporto'],
  love: ['❤️', 'Amore'],
  insightful: ['💡', 'Interessante'],
  funny: ['😄', 'Divertente'],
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
interface Composer {
  editor: HTMLElement;
  button: HTMLButtonElement | null;
  savedText: string | null;
  lastText: string;
}

interface Entry {
  composer: Composer | null;
  wrap: HTMLElement;
  companions: HTMLElement;
  layer: HTMLElement;
  coach: HTMLElement | null;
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
}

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

  async start(): Promise<void> {
    const loadRelations = async () => {
      const [settings, profiles] = await Promise.all([settingsItem.getValue(), profilesItem.getValue()]);
      this.relations = normalizeProfile(profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0]).relations;
      this.enabled = settings.pageBadges !== false;
      if (!this.enabled) this.clear();
      this.redrawAll(true);
    };
    await loadRelations();
    this.unwatch.push(settingsItem.watch(() => void loadRelations()), profilesItem.watch(() => void loadRelations()));
    this.unwatch.push(dbVersionItem.watch(() => this.scheduleRefresh()));
    // Il layout della card cambia con la larghezza della finestra: si riallinea.
    let resizeTimer: number | undefined;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => this.entries.forEach((e) => this.place(e)), 150);
    };
    window.addEventListener('resize', onResize);
    this.unwatch.push(() => window.removeEventListener('resize', onResize));

    // Box commento di LinkedIn: si ascolta cosa scrive l'utente (senza toccare l'editor).
    const onInput = (e: Event) => this.onComposerInput(e);
    const onClick = (e: MouseEvent) => this.onComposerSubmit(e);
    document.addEventListener('input', onInput, true);
    document.addEventListener('click', onClick, true);
    this.unwatch.push(() => {
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('click', onClick, true);
    });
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
        window.setTimeout(() => b.remove(), 250);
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
      entry.layer.append(b);
      c.button = b;
    }
    // Se il testo cambia dopo il salvataggio si può salvare la nuova versione.
    if (c.savedText !== null && c.savedText !== text) c.savedText = null;
    this.paintSaveButton(entry);
    this.positionSaveButton(entry);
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
    label.textContent = saved ? 'Salvato come esempio' : 'Salva come esempio';
    b.append(ico, label);
    b.title = saved ? 'L’AI prenderà spunto da questo commento' : 'Usa questo commento come esempio di stile per le prossime proposte';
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

  private positionSaveButton(entry: Entry): void {
    const b = entry.composer?.button;
    if (!b) return;
    const origin = entry.host.getBoundingClientRect();
    const r = this.composerBox(entry).getBoundingClientRect();
    b.style.top = `${Math.round(r.top - origin.top - 13)}px`;
    b.style.right = `${Math.round(origin.right - r.right + 12)}px`;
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
    if (!/^(commenta|comment|pubblica|post|rispondi|reply|invia)$/i.test(label)) return;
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
    void sendToBackground({ type: 'answer:used', urn: entry.urn, text });
    c.button?.remove();
    entry.composer = null;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = 'Commento salvato tra le risposte usate';
    const origin = entry.host.getBoundingClientRect();
    const r = button.getBoundingClientRect();
    toast.style.top = `${Math.round(r.top - origin.top - 34)}px`;
    toast.style.right = `${Math.round(origin.right - r.right)}px`;
    entry.layer.append(toast);
    window.setTimeout(() => toast.remove(), 2700);
  }

  stop(): void {
    this.unwatch.forEach((u) => u());
    this.unwatch = [];
    clearTimeout(this.refreshTimer);
    this.clear();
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
    style.textContent = BADGE_CSS;
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'pill s-collected';
    const pop = document.createElement('div');
    pop.className = 'pop';
    pop.hidden = true;
    const companions = document.createElement('span');
    companions.className = 'companions';
    wrap.append(companions, pill, pop);
    // Livello per la guida e l'anello sul pulsante di LinkedIn (coordinate relative alla card).
    const layer = document.createElement('div');
    layer.className = 'layer';
    root.append(style, layer, wrap);

    // Nessun evento del badge deve arrivare alla card (che aprirebbe il post).
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }
    pill.addEventListener('click', () => this.togglePop(entry));

    const entry: Entry = { composer: null, wrap, companions, layer, coach: null, coachTimer: undefined, coachShown: false, urn: post.urn, token: cardToken(card), post, card, host, pill, pop, status: null, drawn: '', celebrated: false };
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
    entry.card = card;
    if (entry.host.parentElement !== card) card.prepend(entry.host);
    requestAnimationFrame(() => this.place(entry));
  }

  /**
   * Allinea il badge al menu "…" della card: stessa riga, poco a sinistra.
   * Il menu è il pulsante più a sinistra tra quelli in alto a destra della
   * card (indipendente dalla lingua dell'interfaccia).
   */
  private place(entry: Entry): void {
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
    for (const e of this.entries.values()) {
      clearTimeout(e.coachTimer);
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
    const tag = classifyAuthor(entry.post, this.relations);
    if (tag) return tag.kind;
    const a = entry.status?.audience;
    return a === 'lead' || a === 'colleague' || a === 'competitor' ? a : 'other';
  }

  private draw(entry: Entry): void {
    const s = entry.status;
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
        label = 'Raccolto';
        break;
      case 'pending':
        label = 'Analisi…';
        break;
      case 'paused':
        label = '⏸ In pausa';
        break;
      case 'comment':
        label = '💬 Commenta';
        break;
      case 'repost':
        label = '🔁 Condividi';
        break;
      case 'react': {
        const [emoji, text] = REACTION_EMOJI[s?.reaction ?? 'like'] ?? REACTION_EMOJI.like!;
        label = `${emoji} ${text}`;
        break;
      }
      case 'skip':
        label = 'Ignorato';
        break;
      case 'filtered':
        label = 'Filtrato';
        break;
      case 'error':
        label = '⚠ Errore';
        break;
      case 'done':
        label = '✓ Fatto';
        break;
      default:
        label = 'Scartato';
    }

    const pill = entry.pill;
    // Raccolto e filtrato sono discreti: solo icona, il testo compare al passaggio del mouse.
    pill.className = `pill s-${state}${state === 'react' ? ` r-${s?.reaction ?? 'like'}` : ''}${state === 'collected' || state === 'filtered' ? ' compact' : ''}`;
    pill.replaceChildren();
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.innerHTML = MARK_SVG; // costante nostra, nessun dato esterno
    pill.append(mark);
    if (relation !== 'other' && !analyzed) {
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
    if (s?.relevance != null && ['comment', 'repost', 'react'].includes(state)) {
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = String(s.relevance);
      pill.append(score);
    }
    pill.setAttribute('aria-label', `Interactor: ${label}`);
    pill.title = `Interactor · ${label}${relation !== 'other' ? ` · ${RELATIONSHIP_LABELS[relation]}` : ''}`;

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
    if (!entry.pop.hidden) this.fillPop(entry);
  }

  /** Badge compagni a sinistra della chip: relazione, segnale lead, ricondivisione. */
  private drawCompanions(entry: Entry, analyzed: boolean, relation: Relationship): void {
    entry.companions.replaceChildren();
    if (!analyzed) return;
    const minis: [string, string][] = [];
    if (relation !== 'other') minis.push([relation, RELATIONSHIP_LABELS[relation]]);
    if (entry.status?.leadSignal) minis.push(['signal', '🎯 Segnale']);
    if (entry.post.reshare) minis.push(['repost', '🔁 Ricondiviso']);
    minis.forEach(([cls, text], i) => {
      const m = document.createElement('span');
      m.className = `mini ${cls}`;
      m.style.setProperty('--i', String(i));
      m.textContent = text;
      if (cls === 'signal' && entry.status?.leadSignal) m.title = entry.status.leadSignal;
      entry.companions.append(m);
    });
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
    entry.coach = null;
    const ring = entry.layer.querySelector('.target-ring');
    if (!coach) {
      ring?.remove();
      return;
    }
    if (animate) {
      coach.classList.add('out');
      window.setTimeout(() => {
        coach.remove();
        ring?.remove();
      }, 250);
    } else {
      coach.remove();
      ring?.remove();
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
    const [rEmoji, rLabel] = REACTION_EMOJI[s?.reaction ?? 'like'] ?? REACTION_EMOJI.like!;
    const content: Record<CoachKind, { emoji: string; title: string; steps: string[] }> = {
      react: {
        emoji: rEmoji,
        title: `Lascia «${rLabel}»`,
        steps: s?.reaction && s.reaction !== 'like' ? ['Passa il mouse su Consiglia', `Scegli ${rEmoji} ${rLabel}`] : ['Clicca su Consiglia'],
      },
      comment: { emoji: '💬', title: 'Lascia un commento', steps: ['Copia la bozza', 'Clicca Commenta e incolla', 'Rileggi e pubblica'] },
      repost: { emoji: '🔁', title: 'Ricondividi con un pensiero', steps: ['Copia il testo', 'Clicca Diffondi → «con i tuoi pensieri»', 'Incolla e pubblica'] },
    };
    const c = content[kind];

    const coach = el('div', 'coach');
    const head = el('div', 'head');
    const close = el('button', 'x', '✕');
    close.setAttribute('aria-label', 'Chiudi');
    close.addEventListener('click', () => this.hideCoach(entry));
    head.append(el('span', 'emoji', c.emoji), el('span', 'title', c.title), close);
    const ol = el('ol');
    for (const step of c.steps) ol.append(el('li', '', step));
    const actions = el('div', 'actions');
    if (kind !== 'react' && s?.draft) {
      const copy = el('button', 'cbtn primary', kind === 'comment' ? 'Copia bozza' : 'Copia testo');
      copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText(s.draft ?? '');
        void sendToBackground({ type: 'answer:used', urn: entry.urn, text: s.draft ?? '' });
        copy.textContent = 'Copiato ✓';
      });
      actions.append(copy);
    }
    const ok = el('button', 'cbtn', kind === 'react' ? 'Fatto' : 'Ho capito');
    ok.addEventListener('click', () => {
      if (kind === 'react') void sendToBackground({ type: 'posts:done', urns: [entry.urn] });
      this.hideCoach(entry);
    });
    actions.append(ok);
    coach.append(head, ol, actions);

    const ring = el('div', 'target-ring');
    entry.layer.append(ring, coach);
    entry.coach = coach;

    const position = () => {
      const origin = entry.host.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      const width = 270;
      const centerX = r.left + r.width / 2 - origin.left;
      const left = Math.max(8, Math.min(centerX - 32, origin.width - width - 8));
      Object.assign(ring.style, {
        left: `${r.left - origin.left - 4}px`,
        top: `${r.top - origin.top - 4}px`,
        width: `${r.width + 8}px`,
        height: `${r.height + 8}px`,
      });
      coach.style.left = `${left}px`;
      coach.style.top = `${r.top - origin.top - coach.offsetHeight - 14}px`;
      coach.style.setProperty('--ax', `${centerX - left}px`);
      coach.style.setProperty('--ox', `${centerX - left}px`);
    };
    position();
    requestAnimationFrame(position);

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
    for (const e of this.entries.values()) if (e !== entry) e.pop.hidden = true;
    entry.pop.hidden = !entry.pop.hidden;
    if (!entry.pop.hidden) this.fillPop(entry);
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
    const close = el('button', 'btn', 'Chiudi');
    close.addEventListener('click', () => (pop.hidden = true));

    if (!s || s.state === 'collected' || s.state === 'filtered' || s.state === 'error' || (s.state === 'analyzed' && s.action === 'skip')) {
      pop.append(
        el(
          'p',
          '',
          !s || s.state === 'collected'
            ? 'Post raccolto. Analizzalo per avere una proposta di commento, ricondivisione o reazione.'
            : s.state === 'error'
              ? `Errore: ${s.reason ?? 'sconosciuto'}`
              : (s.reason ?? 'Il modello consiglia di saltarlo.'),
        ),
      );
      const analyze = el('button', 'btn primary', s?.state === 'analyzed' ? 'Rianalizza' : 'Analizza');
      analyze.addEventListener('click', () => {
        void sendToBackground({ type: 'posts:analyze', urns: [entry.urn] });
        entry.status = { ...(s ?? { urn: entry.urn, userState: 'open' }), state: 'pending' } as PostBadgeStatus;
        this.draw(entry);
        pop.hidden = true;
      });
      row.append(close, analyze);
    } else if (s.state === 'pending' && s.paused) {
      pop.append(el('p', '', `L'analisi è in pausa: ${s.pauseReason ?? 'controlla il provider nelle impostazioni.'}`));
      const retry = el('button', 'btn primary', 'Riprova');
      retry.addEventListener('click', () => {
        void sendToBackground({ type: 'queue:unblock' });
        entry.status = { ...s, paused: false };
        this.draw(entry);
        pop.hidden = true;
      });
      row.append(close, retry);
    } else if (s.state === 'pending') {
      pop.append(el('p', '', 'Analisi in corso: la proposta compare qui e nel pannello.'));
      row.append(close);
    } else {
      if (s.reason) pop.append(el('p', '', s.reason));
      if (s.leadSignal) pop.append(el('div', 'lead', `Segnale lead: ${s.leadSignal}`));
      if (s.draft) pop.append(el('div', 'draft', s.draft));
      const how = el('button', 'btn secondary', 'Come fare');
      how.addEventListener('click', () => {
        pop.hidden = true;
        this.showCoach(entry);
      });
      if (s.draft) {
        const copy = el('button', 'btn primary', 'Copia');
        copy.addEventListener('click', async () => {
          await navigator.clipboard.writeText(s.draft ?? '');
          void sendToBackground({ type: 'answer:used', urn: entry.urn, text: s.draft ?? '' });
          copy.textContent = 'Copiato';
          setTimeout(() => (copy.textContent = 'Copia'), 1400);
        });
        row.append(close, how, copy);
      } else {
        row.append(close, how);
      }
    }
    pop.append(row);
  }
}
