import { linkedinMeItem, parseCommentUrn, slugOf, type PastComment } from '@/lib/past-comments';
import { sendToBackground } from '@/lib/messaging';
import { t } from '@/lib/i18n';
import { extractPost } from './extract';
import { DEFAULT_SELECTORS, type Selectors } from './selectors';

type Found = Omit<PastComment, 'status' | 'foundAt'>;

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Il tuo profilo: nella pagina attività è nell'URL, nel feed è il link più
 * frequente fuori dal feed (scheda profilo a sinistra, menu «Tu»).
 */
export function detectMe(doc: Document = document, sel: Selectors = DEFAULT_SELECTORS): string | null {
  const fromUrl = /^\/in\/([^/]+)\/recent-activity/.exec(location.pathname);
  if (fromUrl && fromUrl[1] !== 'me') return decodeURIComponent(fromUrl[1]!).toLowerCase();
  const counts = new Map<string, number>();
  for (const a of doc.querySelectorAll<HTMLAnchorElement>('aside a[href*="/in/"], header a[href*="/in/"], nav a[href*="/in/"]')) {
    if (sel.feed && a.closest(sel.feed)) continue;
    const slug = slugOf(a.getAttribute('href'));
    if (slug && slug !== 'me') counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** I tuoi commenti dentro una card, con il post a cui rispondono. */
export function myComments(card: Element, slug: string, source: Found['source'], sel: Selectors = DEFAULT_SELECTORS): Found[] {
  const out: Found[] = [];
  const comments = [...card.querySelectorAll(sel.commentScope)];
  if (!comments.length) return out;
  let post: Found['post'] | null = null;
  for (const c of comments) {
    const ids = parseCommentUrn(c.getAttribute('componentkey') ?? '');
    if (!ids) continue;
    // L'autore del commento è il primo link profilo dentro il commento.
    const author = slugOf(c.querySelector('a[href*="/in/"]')?.getAttribute('href'));
    if (author !== slug) continue;
    // Il testo del commento (non quelli delle risposte annidate di altri).
    const textEl = [...c.querySelectorAll(sel.text)].find((el) => el.closest(sel.commentScope) === c);
    const text = clean(textEl?.textContent);
    if (text.length < 3) continue;
    post ??= extractPost(card, () => ids.postUrn, Date.now(), sel);
    if (!post) return out;
    out.push({ commentUrn: ids.commentUrn, postUrn: ids.postUrn, text, post: { ...post, urn: post.hasRealUrn ? post.urn : ids.postUrn }, source });
  }
  return out;
}

/**
 * Raccoglie i tuoi commenti passati e li manda al background come candidati
 * (si confermano nel pannello). Ogni commento viene inviato una sola volta per pagina.
 */
export class PastCommentScanner {
  private sent = new Set<string>();
  private slug: string | null = null;
  private toast: { host: HTMLElement; text: HTMLElement } | null = null;
  private total = 0;

  constructor(private source: Found['source']) {}

  async init(): Promise<void> {
    const detected = detectMe();
    const stored = await linkedinMeItem.getValue();
    this.slug = detected ?? stored?.slug ?? null;
    if (detected && detected !== stored?.slug) await linkedinMeItem.setValue({ slug: detected, at: Date.now() });
  }

  scan(cards: Iterable<Element>): void {
    if (!this.slug) return;
    const found: Found[] = [];
    for (const card of cards) for (const f of myComments(card, this.slug, this.source)) if (!this.sent.has(f.commentUrn)) found.push(f);
    if (!found.length) return;
    for (const f of found) this.sent.add(f.commentUrn);
    void sendToBackground({ type: 'past:found', items: found })
      .then((res) => {
        const added = (res as { added?: number } | undefined)?.added ?? 0;
        if (added && this.source === 'activity') this.showToast(added);
      })
      .catch(() => {});
  }

  /** Conferma discreta nella pagina attività: quanti commenti sono pronti da rivedere nel pannello. */
  private showToast(added: number): void {
    this.total += added;
    if (!this.toast) {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed!important;right:20px!important;bottom:20px!important;z-index:900!important;';
      const root = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = `
        .t { display:flex; align-items:center; gap:10px; padding:10px 14px; border-radius:8px; background:#fff; color:rgba(0,0,0,.9);
          box-shadow:0 0 0 1px rgba(140,140,140,.2),0 6px 18px rgba(0,0,0,.18); font:600 13px/1.3 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;
          animation:in .3s cubic-bezier(.16,1,.3,1) both; }
        .d { width:8px; height:8px; border-radius:50%; background:#01754f; flex:none; }
        .s { font-weight:400; color:rgba(0,0,0,.6); }
        @keyframes in { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
        @media (prefers-reduced-motion: reduce) { .t { animation:none; } }`;
      const box = document.createElement('div');
      box.className = 't';
      box.setAttribute('role', 'status');
      const dot = document.createElement('span');
      dot.className = 'd';
      const text = document.createElement('span');
      box.append(dot, text);
      root.append(style, box);
      document.documentElement.append(host);
      this.toast = { host, text };
    }
    this.toast.text.replaceChildren(
      document.createTextNode(t('content.past.found', { count: this.total })),
      Object.assign(document.createElement('span'), { className: 's', textContent: ` · ${t('content.past.review')}` }),
    );
  }

  stop(): void {
    this.toast?.host.remove();
    this.toast = null;
  }
}
