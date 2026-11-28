import { commentAdviceItem, commentUrnFromKey, type CommentAdvice, type FeedComment } from '@/lib/comment-advice-store';
import { t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import { classifyAuthor, RELATIONSHIP_LABELS } from '@/lib/relationships';
import { normalizeProfile, type Relations } from '@/lib/profiles';
import { profilesItem, settingsItem } from '@/lib/settings';
import { fullText, type RawPost } from '@/lib/types';
import { FloatingLayer } from './badges/floating';
import { BADGE_CSS, MARK_SVG } from './badges/styles';
import { themed, watchTheme } from './theme';

const COMMENT_SEL = '[componentkey^="replaceableComment"]';
const REPLY_RE = /^(rispondi|reply|répondre|responder|antworten)$/i;
const REACTION_EMOJI: Record<string, string> = { like: '👍', celebrate: '👏', support: '🤝', love: '❤️', insightful: '💡', funny: '😄' };
const FONT = `-apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif`;

const ADVISOR_CSS = `
.ca-chip {
  all: unset; position: absolute; pointer-events: auto; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px 0 3px;
  border-radius: 999px; font: 600 12px/1 ${FONT}; white-space: nowrap; color: #0a66c2; background: #fff; box-shadow: inset 0 0 0 1px rgba(10,102,194,.45);
  transition: background .15s ease, box-shadow .15s ease, color .15s ease, transform .1s ease; animation: caIn .35s cubic-bezier(.34,1.56,.64,1) both;
}
.ca-chip:hover { background: rgba(112,181,249,.12); box-shadow: inset 0 0 0 1.5px #0a66c2; }
.ca-chip:active { transform: scale(.96); }
.ca-chip:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.ca-chip .cm { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: #eef0fb; flex: none; }
.ca-chip .cm svg { width: 12px; height: 12px; }
.ca-chip.busy .cm { background: transparent; box-shadow: inset 0 0 0 2px rgba(10,102,194,.2); position: relative; }
.ca-chip.busy .cm::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid transparent; border-top-color: #0a66c2; animation: caSpin .8s linear infinite; }
.ca-chip.busy .cm svg { display: none; }
.ca-chip.reply { color: #fff; background: #0a66c2; box-shadow: none; }
.ca-chip.reply:hover { background: #004182; }
.ca-chip.react { color: #915907; background: #fcf0d8; box-shadow: inset 0 0 0 1px #f3d8a3; }
.ca-chip.skip { color: rgba(0,0,0,.6); background: #fff; box-shadow: inset 0 0 0 1px rgba(0,0,0,.15); }
.ca-chip.error { color: #b24020; box-shadow: inset 0 0 0 1px #f5c48a; }
.ca-chip.reply .cm, .ca-chip.react .cm, .ca-chip.skip .cm { background: rgba(255,255,255,.95); }

.ca-pop {
  pointer-events: auto; width: 340px; max-width: calc(100vw - 24px); padding: 12px; border-radius: 10px; background: #fff; color: rgba(0,0,0,.9);
  font: 400 13px/1.45 ${FONT}; box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 8px 24px rgba(0,0,0,.18); animation: caPop .22s cubic-bezier(.16,1,.3,1) both;
}
.ca-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 12px; color: rgba(0,0,0,.6); }
.ca-head b { color: rgba(0,0,0,.9); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px; }
.ca-head .rel { padding: 1px 7px; border-radius: 999px; font-weight: 600; font-size: 11px; background: #eef3f8; color: #004182; }
.ca-x { all: unset; cursor: pointer; margin-left: auto; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; color: rgba(0,0,0,.6); }
.ca-x:hover { background: rgba(0,0,0,.08); }
.ca-x:focus-visible, .ca-btn:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.ca-verdict { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; margin-bottom: 2px; }
.ca-verdict .ico { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 50%; font-size: 15px; background: #eef3f8; }
.ca-verdict.reply .ico { background: #0a66c2; color: #fff; }
.ca-verdict.react .ico { background: #fcf0d8; }
.ca-verdict.skip .ico { background: rgba(0,0,0,.06); color: rgba(0,0,0,.6); }
.ca-reason { margin: 0 0 10px 36px; color: rgba(0,0,0,.6); }
.ca-draft {
  display: block; width: 100%; min-height: 72px; margin: 0 0 10px; padding: 8px 10px; border: 1px solid rgba(0,0,0,.3); border-radius: 8px; resize: vertical;
  font: 400 13px/1.45 ${FONT}; color: inherit; background: #fff; box-sizing: border-box;
}
.ca-draft:focus { outline: none; border-color: #0a66c2; box-shadow: 0 0 0 1px #0a66c2; }
.ca-actions { display: flex; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
.ca-btn {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; height: 28px; padding: 0 12px; border-radius: 999px; font: 600 13px/1 ${FONT};
  color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease;
}
.ca-btn:hover { background: rgba(112,181,249,.12); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.ca-btn.primary { color: #fff; background: #0a66c2; box-shadow: none; }
.ca-btn.primary:hover { background: #004182; color: #fff; }
.ca-err { margin: 0 0 10px; color: #b24020; }
.ca-note { margin: 8px 0 0; font-size: 11px; color: rgba(0,0,0,.6); }
@keyframes caIn { from { opacity: 0; transform: translateX(-4px) scale(.9); } to { opacity: 1; transform: none; } }
@keyframes caPop { from { opacity: 0; transform: translateY(-4px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes caSpin { to { transform: rotate(360deg); } }
@media (prefers-color-scheme: dark) {
  .ca-chip { color: #71b7fb; background: #1b1f23; box-shadow: inset 0 0 0 1px rgba(113,183,251,.5); }
  .ca-chip:hover { background: rgba(113,183,251,.1); box-shadow: inset 0 0 0 1.5px #71b7fb; }
  .ca-chip .cm { background: rgba(255,255,255,.92); }
  .ca-chip.reply { color: #000; background: #71b7fb; }
  .ca-chip.reply:hover { background: #a8d4ff; }
  .ca-chip.react { color: #e7a33e; background: rgba(231,163,62,.12); box-shadow: inset 0 0 0 1px rgba(231,163,62,.35); }
  .ca-chip.skip { color: rgba(255,255,255,.6); background: #1b1f23; box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
  .ca-pop { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 8px 24px rgba(0,0,0,.6); }
  .ca-head, .ca-reason, .ca-note, .ca-x { color: rgba(255,255,255,.6); }
  .ca-head b { color: rgba(255,255,255,.9); }
  .ca-head .rel { background: rgba(113,183,251,.12); color: #a8d4ff; }
  .ca-x:hover { background: rgba(255,255,255,.08); }
  .ca-verdict .ico { background: rgba(255,255,255,.08); }
  .ca-verdict.reply .ico { background: #71b7fb; color: #000; }
  .ca-verdict.react .ico { background: rgba(231,163,62,.15); }
  .ca-draft { background: #1b1f23; border-color: rgba(255,255,255,.3); }
  .ca-btn { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .ca-btn:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.1); }
  .ca-btn.primary { color: #000; background: #71b7fb; }
  .ca-btn.primary:hover { background: #a8d4ff; }
}
`;

const CSS = themed(BADGE_CSS + ADVISOR_CSS);
/** Stili della chip, nel suo shadow root dentro il commento. */
const CHIP_CSS = themed(`:host { all: initial; }\n.wrap { position: absolute; left: 0; top: 0; }\n${ADVISOR_CSS}`);
/** Ogni quanto si riallineano le chip (i contatori del commento possono comparire dopo). */
const REPLACE_MS = 1000;

interface Item {
  root: Element;
  card: Element;
  post: RawPost;
  comment: FeedComment;
  reply: HTMLElement;
  chip: HTMLButtonElement;
  /** Ancora a dimensione zero dentro il commento: la chip scorre con la pagina, senza ritardi. */
  host: HTMLElement;
  wrap: HTMLElement;
  state: 'idle' | 'busy' | 'error';
  error?: string;
  /** Fine della riga «Consiglia · Rispondi» (con i contatori) e spazio tra i gruppi: ricalcolati ogni tanto. */
  row?: { after: number; gap: number };
}

/**
 * Misura la riga delle azioni del commento: dove finisce (dopo «Rispondi» e il
 * suo eventuale contatore) e lo spazio che LinkedIn lascia tra un gruppo e
 * l'altro, così il pulsante di Tandem si allinea con lo stesso respiro.
 */
export function measureRow(root: Element, reply: Element): { after: number; gap: number } {
  const r = reply.getBoundingClientRect();
  const box = root.getBoundingClientRect();
  const mid = r.top + r.height / 2;
  const onRow = [...root.querySelectorAll('button, span, p, a')]
    .filter((el) => !el.contains(reply) && !reply.contains(el))
    .map((el) => el.getBoundingClientRect())
    .filter((b) => b.width > 0 && Math.abs(b.top + b.height / 2 - mid) < 14 && b.right <= box.left + box.width * 0.6);
  // Dopo «Rispondi»: il contatore delle risposte, se c'è.
  const end = Math.max(r.right, ...onRow.filter((b) => b.left >= r.left - 1).map((b) => b.right));
  // Prima di «Rispondi»: il gruppo «Consiglia» col suo contatore; lo spazio fino a «Rispondi» è il respiro di LinkedIn.
  // Spazio visivo: dal contatore di «Consiglia» all'icona di «Rispondi» (il pulsante ha del padding).
  const iconLeft = reply.querySelector('svg')?.getBoundingClientRect().left || r.left;
  const before = onRow.filter((b) => b.right <= r.left + 1).map((b) => b.right);
  const gap = before.length ? iconLeft - Math.max(...before) : 14;
  // Distanza da «Rispondi» (non coordinate assolute): resta valida mentre la pagina scorre.
  return { after: Math.round(end - r.right), gap: Math.min(24, Math.max(10, Math.round(gap))) };
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Commento in anteprima: autore (nome e headline), testo e URN dal componentkey. */
export function readComment(root: Element): FeedComment | null {
  const urn = commentUrnFromKey(root.getAttribute('componentkey'));
  const text = clean(root.querySelector('[data-testid="expandable-text-box"]')?.textContent);
  if (!urn || !text) return null;
  const link = [...root.querySelectorAll<HTMLAnchorElement>('a[href*="/in/"], a[href*="/company/"], a[href*="/showcase/"], a[href*="/school/"]')].find(
    (a) => !a.querySelector('figure, img') && clean(a.textContent),
  );
  if (!link) return null;
  const parts = [...link.querySelectorAll('p, div > div')].map((e) => clean(e.textContent)).filter(Boolean);
  const nameEl = link.querySelector('div > div, span') ?? link;
  const authorName = clean(nameEl.textContent).split('•')[0]!.trim() || clean(link.textContent).split('•')[0]!.trim();
  const headline = clean(link.querySelector('p')?.textContent) || parts.find((p) => p !== authorName && !p.startsWith('•'));
  const href = link.getAttribute('href') ?? undefined;
  return {
    urn,
    authorName: authorName.slice(0, 120),
    authorHeadline: headline?.slice(0, 200) || undefined,
    authorUrl: href ? new URL(href, 'https://www.linkedin.com').href.split('?')[0] : undefined,
    text: text.slice(0, 2000),
  };
}

function replyButton(root: Element): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>('button')].find((b) => REPLY_RE.test(clean(b.getAttribute('aria-label') ?? b.textContent)) && b.getClientRects().length > 0) ?? null;
}

/** Pulsante «Consiglia» del commento: l'ultimo visibile prima di «Rispondi». */
function likeButton(root: Element, reply: Element): HTMLElement | null {
  const buttons = [...root.querySelectorAll<HTMLElement>('button')].filter((b) => b.getBoundingClientRect().width > 0);
  const i = buttons.indexOf(reply as HTMLElement);
  return i > 0 ? buttons[i - 1]! : null;
}

/**
 * Commenti in anteprima nel feed (spesso dei tuoi collegamenti): accanto a
 * «Rispondi» un pulsante chiede all'AI cosa conviene fare (rispondere,
 * reagire o lasciar stare), con la risposta già pronta. Mai pubblicata da Tandem.
 */
export class CommentAdvisor {
  private floating: FloatingLayer | null = null;
  private items = new Map<string, Item>();
  private posts = new WeakMap<Element, RawPost>();
  private advice: Record<string, CommentAdvice> = {};
  private relations: Relations = normalizeProfile({}).relations;
  private enabled = true;
  private pop: { el: HTMLElement; item: Item } | null = null;
  private unwatch: (() => void)[] = [];
  private dark = false;
  private timer: number | undefined;
  private resize: ResizeObserver | null = null;

  async start(): Promise<void> {
    this.floating = new FloatingLayer(CSS);
    this.unwatch.push(
      watchTheme((dark) => {
        this.dark = dark;
        this.floating?.root.classList.toggle('li-dark', dark);
        for (const item of this.items.values()) item.wrap.classList.toggle('li-dark', dark);
      }),
    );
    // Commento espanso o finestra ridimensionata: si riallinea; i contatori arrivano anche dopo, quindi un controllo ogni secondo.
    this.resize = new ResizeObserver((entries) => {
      for (const e of entries) for (const item of this.items.values()) if (item.root === e.target) this.place(item);
    });
    this.timer = window.setInterval(() => {
      const h = window.innerHeight;
      for (const item of [...this.items.values()]) {
        // Solo vicino alla parte visibile: i commenti lontani si riallineano quando ci si arriva.
        const r = item.root.getBoundingClientRect();
        if (!item.root.isConnected || (r.bottom > -h && r.top < 2 * h)) this.place(item);
      }
    }, REPLACE_MS);
    const load = async () => {
      const [settings, profiles, advice] = await Promise.all([settingsItem.getValue(), profilesItem.getValue(), commentAdviceItem.getValue()]);
      this.enabled = settings.pageBadges !== false;
      this.relations = normalizeProfile(profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0]).relations;
      this.advice = advice ?? {};
      if (!this.enabled) this.clear();
      for (const item of this.items.values()) this.paint(item);
    };
    await load();
    this.unwatch.push(settingsItem.watch(() => void load()), profilesItem.watch(() => void load()));
    this.unwatch.push(
      commentAdviceItem.watch((a) => {
        this.advice = a ?? {};
        for (const item of this.items.values()) this.paint(item);
      }),
    );
    const onDown = (e: Event) => {
      if (this.pop && !this.floating?.contains(e.target, e.composedPath())) this.closePop();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') this.closePop();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    this.unwatch.push(() => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    });
  }

  stop(): void {
    clearInterval(this.timer);
    this.resize?.disconnect();
    this.resize = null;
    this.unwatch.forEach((u) => u());
    this.unwatch = [];
    this.clear();
    this.floating?.destroy();
    this.floating = null;
  }

  /** Post riconosciuto: si cercano i suoi commenti in anteprima. */
  attach(card: Element, post: RawPost): void {
    this.posts.set(card, post);
    this.scan(card);
  }

  /** La card è cambiata (commento caricato dopo, o ricreato da LinkedIn): si ricontrolla. */
  scan(card: Element): void {
    const post = this.posts.get(card);
    if (!post || !this.enabled || !this.floating) return;
    for (const root of card.querySelectorAll(COMMENT_SEL)) {
      // Solo commenti di primo livello: le risposte annidate stanno dentro un altro commento.
      if (root.parentElement?.closest(COMMENT_SEL)) continue;
      const urn = commentUrnFromKey(root.getAttribute('componentkey'));
      if (!urn) continue;
      const existing = this.items.get(urn);
      if (existing && existing.root === root && existing.reply.isConnected && existing.host.isConnected) continue;
      const comment = readComment(root);
      const reply = replyButton(root);
      if (!comment || !reply) continue;
      if (existing) {
        this.unmount(existing);
      }
      const host = document.createElement('div');
      this.mount({ root, card, post, comment, reply, chip: document.createElement('button'), host, wrap: document.createElement('div'), state: 'idle' });
    }
  }

  private clear(): void {
    this.closePop();
    for (const item of [...this.items.values()]) this.unmount(item);
  }

  private mount(item: Item): void {
    const { chip, host, wrap, root } = item;
    chip.type = 'button';
    chip.addEventListener('click', () => this.onChip(item));
    // Posizionata in assoluto, a dimensione zero: non sposta niente nel layout del commento.
    host.style.cssText =
      'position:absolute!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;z-index:2!important;pointer-events:none!important;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CHIP_CSS;
    wrap.className = this.dark ? 'wrap li-dark' : 'wrap';
    wrap.append(chip);
    shadow.append(style, wrap);
    // I click sulla chip non devono arrivare a LinkedIn (aprirebbero il post).
    for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown']) host.addEventListener(type, (e) => e.stopPropagation());
    root.prepend(host);
    this.items.set(item.comment.urn, item);
    this.resize?.observe(root);
    this.paint(item);
    requestAnimationFrame(() => this.place(item));
  }

  private unmount(item: Item): void {
    if (this.pop?.item === item) this.closePop();
    this.resize?.unobserve(item.root);
    item.host.remove();
    if (this.items.get(item.comment.urn) === item) this.items.delete(item.comment.urn);
  }

  /** Allinea la chip dopo la riga «Consiglia · Rispondi», in coordinate relative all'ancora (scorre con il commento). */
  private place(item: Item): void {
    if (!item.reply.isConnected || !item.host.isConnected) {
      this.unmount(item);
      return;
    }
    const r = item.reply.getBoundingClientRect();
    if (!r.width) return;
    item.row = measureRow(item.root, item.reply);
    const o = item.host.getBoundingClientRect();
    item.chip.style.left = `${Math.round(r.right + item.row.after + item.row.gap - o.left)}px`;
    item.chip.style.top = `${Math.round(r.top + r.height / 2 - 12 - o.top)}px`;
  }

  /** Aspetto del pulsante: da chiedere, in corso, o il verdetto già pronto. */
  private paint(item: Item): void {
    const chip = item.chip;
    const advice = this.advice[item.comment.urn];
    const mark = document.createElement('span');
    mark.className = 'cm';
    mark.innerHTML = MARK_SVG; // costante nostra
    const label = document.createElement('span');
    let cls = 'ca-chip';
    if (item.state === 'busy') {
      cls += ' busy';
      label.textContent = t('content.commentAdvice.busy');
    } else if (item.state === 'error') {
      cls += ' error';
      label.textContent = t('content.commentAdvice.retry');
    } else if (advice) {
      cls += ` ${advice.action}`;
      label.textContent =
        advice.action === 'reply'
          ? t('content.commentAdvice.chip.reply')
          : advice.action === 'react'
            ? `${REACTION_EMOJI[advice.reaction ?? 'like']} ${t(`common.reaction.${advice.reaction ?? 'like'}`)}`
            : t('content.commentAdvice.chip.skip');
    } else {
      label.textContent = t('content.commentAdvice.ask');
    }
    chip.className = cls;
    chip.replaceChildren(mark, label);
    chip.setAttribute('aria-label', t('content.commentAdvice.aria', { name: item.comment.authorName }));
    chip.setAttribute('aria-busy', String(item.state === 'busy'));
    if (this.pop?.item === item) this.fillPop(item);
  }

  private onChip(item: Item): void {
    if (item.state === 'busy') return;
    if (this.advice[item.comment.urn] && item.state !== 'error') {
      if (this.pop?.item === item) this.closePop();
      else this.openPop(item);
      return;
    }
    void this.ask(item);
  }

  private async ask(item: Item): Promise<void> {
    item.state = 'busy';
    item.error = undefined;
    this.paint(item);
    try {
      const post = item.post;
      const res = (await sendToBackground({
        type: 'comment:advise',
        post: { urn: post.urn, authorName: post.authorName, authorHeadline: post.authorHeadline, text: fullText(post) },
        comment: item.comment,
      })) as { ok: boolean; advice?: CommentAdvice; error?: string } | undefined;
      if (!res?.ok || !res.advice) throw new Error(res?.error ?? t('content.commentAdvice.noResponse'));
      this.advice = { ...this.advice, [item.comment.urn]: res.advice };
      item.state = 'idle';
      this.paint(item);
      this.openPop(item);
    } catch (err) {
      item.state = 'error';
      item.error = err instanceof Error ? err.message : String(err);
      this.paint(item);
      this.openPop(item);
    }
  }

  private closePop(): void {
    const pop = this.pop;
    if (!pop) return;
    this.pop = null;
    this.floating?.remove(pop.el);
  }

  private openPop(item: Item): void {
    this.closePop();
    if (!this.floating) return;
    const el = document.createElement('div');
    el.className = 'ca-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', t('content.commentAdvice.aria', { name: item.comment.authorName }));
    this.pop = { el, item };
    this.fillPop(item);
    this.floating.add(el, {
      anchor: item.reply,
      place: (node, r, view) => {
        const below = r.bottom + 8 + node.offsetHeight < view.height || r.top - node.offsetHeight - 8 < view.top;
        node.style.top = `${Math.round(below ? r.bottom + 6 : r.top - node.offsetHeight - 6)}px`;
        node.style.left = `${Math.round(Math.max(8, Math.min(r.left - 48, view.width - node.offsetWidth - 8)))}px`;
      },
      onRemove: () => {
        if (this.pop?.el === el) this.pop = null;
      },
    });
  }

  private btn(label: string, primary: boolean, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = primary ? 'ca-btn primary' : 'ca-btn';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  private fillPop(item: Item): void {
    const el = this.pop?.el;
    if (!el) return;
    const advice = this.advice[item.comment.urn];
    const head = document.createElement('div');
    head.className = 'ca-head';
    const who = document.createElement('b');
    who.textContent = item.comment.authorName;
    head.append(who);
    const rel = classifyAuthor(item.comment, this.relations);
    if (rel) {
      const tag = document.createElement('span');
      tag.className = 'rel';
      tag.textContent = RELATIONSHIP_LABELS[rel.kind];
      head.append(tag);
    }
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'ca-x';
    x.textContent = '✕';
    x.setAttribute('aria-label', t('content.commentAdvice.close'));
    x.addEventListener('click', () => this.closePop());
    head.append(x);

    const parts: HTMLElement[] = [head];
    if (item.state === 'error') {
      const p = document.createElement('p');
      p.className = 'ca-err';
      p.textContent = item.error ?? t('content.commentAdvice.noResponse');
      const actions = document.createElement('div');
      actions.className = 'ca-actions';
      actions.append(this.btn(t('content.commentAdvice.retry'), true, () => void this.ask(item)));
      parts.push(p, actions);
    } else if (advice) {
      const verdict = document.createElement('div');
      verdict.className = `ca-verdict ${advice.action}`;
      const ico = document.createElement('span');
      ico.className = 'ico';
      ico.textContent = advice.action === 'reply' ? '↩' : advice.action === 'react' ? REACTION_EMOJI[advice.reaction ?? 'like']! : '–';
      const title = document.createElement('span');
      title.textContent =
        advice.action === 'reply'
          ? t('content.commentAdvice.verdict.reply')
          : advice.action === 'react'
            ? t('content.commentAdvice.verdict.react', { reaction: t(`common.reaction.${advice.reaction ?? 'like'}`) })
            : t('content.commentAdvice.verdict.skip');
      verdict.append(ico, title);
      const reason = document.createElement('p');
      reason.className = 'ca-reason';
      reason.textContent = advice.reason;
      parts.push(verdict, reason);

      const actions = document.createElement('div');
      actions.className = 'ca-actions';
      const again = this.btn(t('content.commentAdvice.again'), false, () => void this.ask(item));
      if (advice.action === 'reply') {
        const draft = document.createElement('textarea');
        draft.className = 'ca-draft';
        draft.value = advice.reply;
        draft.setAttribute('aria-label', t('content.commentAdvice.draftLabel'));
        parts.push(draft);
        actions.append(
          again,
          this.btn(t('content.commentAdvice.copyReply'), true, () => void this.copyAndReply(item, draft.value)),
        );
      } else if (advice.action === 'react') {
        actions.append(again, this.btn(t('content.commentAdvice.showMe'), true, () => this.pointAt(item)));
      } else {
        actions.append(again);
      }
      parts.push(actions);
      const note = document.createElement('p');
      note.className = 'ca-note';
      note.textContent = t('content.commentAdvice.note');
      parts.push(note);
    }
    el.replaceChildren(...parts);
  }

  /** Copia la risposta e apre il box di risposta di LinkedIn: incolla e pubblica l'utente. */
  private async copyAndReply(item: Item, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* appunti non disponibili: il testo resta selezionabile nel popover */
    }
    this.closePop();
    item.reply.click();
    this.toast(item.reply, t('content.commentAdvice.copied'));
  }

  /** Anello sul pulsante «Consiglia» del commento, per qualche secondo. */
  private pointAt(item: Item): void {
    const like = likeButton(item.root, item.reply);
    this.closePop();
    if (!like || !this.floating) return;
    const ring = document.createElement('span');
    ring.className = 'target-ring';
    this.floating.add(ring, {
      anchor: like,
      place: (el, r) => {
        el.style.left = `${Math.round(r.left - 4)}px`;
        el.style.top = `${Math.round(r.top - 4)}px`;
        el.style.width = `${Math.round(r.width + 8)}px`;
        el.style.height = `${Math.round(r.height + 8)}px`;
      },
    });
    window.setTimeout(() => this.floating?.remove(ring), 3200);
  }

  private toast(anchor: Element, text: string): void {
    if (!this.floating) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = text;
    this.floating.add(toast, {
      anchor,
      place: (el, r) => {
        el.style.left = `${Math.round(r.left)}px`;
        el.style.top = `${Math.round(r.top - 44)}px`;
      },
    });
    window.setTimeout(() => this.floating?.remove(toast), 2700);
  }
}
