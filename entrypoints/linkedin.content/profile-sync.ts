import { cleanSectionText, detailSlugsFrom, linkedinProfilesItem, type DetailSlug, type LinkedInProfileData } from '@/lib/linkedin-profile';

const POLL_MS = 400;
/** Testo stabile per tante letture di fila: la pagina ha finito di caricare (anche le liste che arrivano scorrendo). */
const STABLE_POLLS = 3;
const PAGE_TIMEOUT_MS = 15_000;

export interface SyncProgress {
  done: number;
  total: number;
  slug: DetailSlug | null;
}

const lines = (el: Element | null | undefined) =>
  (el instanceof HTMLElement ? el.innerText : (el?.textContent ?? ''))
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Nome, headline e località dall'intestazione del profilo (la sezione con la matita di modifica). */
export function readIntro(doc: Document = document): { name: string; headline: string; location: string } {
  const edit = doc.querySelector('main a[href*="/edit/intro"]');
  const section = edit?.closest('section');
  const name = (section?.querySelector('h1, h2')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const all = lines(section);
  const after = all.slice(Math.max(0, all.indexOf(name) + 1));
  const PRONOUNS = /^(he|she|they|lui|lei|loro|él|ella|il|elle)\s*\/\s*\w+$/i;
  const CONTACT = /\s*·?\s*(informazioni di contatto|contact info|información de contacto|coordonnées|kontaktinfo).*$/i;
  const headline = after.find((l) => !PRONOUNS.test(l) && l.length > 3 && !CONTACT.test(l)) ?? '';
  const contactIdx = after.findIndex((l) => CONTACT.test(l));
  let location = '';
  if (contactIdx >= 0) {
    const same = after[contactIdx]!.replace(CONTACT, '').replace(/[\s·]+$/, '').trim();
    // Altrimenti la riga prima del link (saltando i separatori «·»), purché non sia la headline.
    const prev = after.slice(0, contactIdx).reverse().find((l) => !/^[·•|]$/.test(l));
    location = same || (prev && prev !== headline ? prev : '');
  }
  return { name, headline, location: location.replace(/\s*·\s*$/, '') };
}

/** Sezione «Informazioni» (About), se c'è. */
export function readAbout(doc: Document = document): string {
  const section = [...doc.querySelectorAll('main section')].find((s) => /^(informazioni|about|acerca de|infos|info)$/i.test((s.querySelector('h2')?.textContent ?? '').trim()));
  if (!section) return '';
  return cleanSectionText(lines(section).slice(1).join('\n'), 4000);
}

/** Pagina di dettaglio in un iframe trasparente: serve "in pagina" perché le liste lunghe si carichino davvero. */
async function readDetail(slug: string, path: string, cancelled: () => boolean): Promise<string> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText =
    'position:fixed!important;left:0!important;top:0!important;width:1200px!important;height:900px!important;opacity:0!important;pointer-events:none!important;z-index:-1!important;border:0!important;';
  frame.src = `${path}/details/${slug}/`;
  document.body.append(frame);
  try {
    const t0 = performance.now();
    let last = -1;
    let stable = 0;
    let text = '';
    while (performance.now() - t0 < PAGE_TIMEOUT_MS && !cancelled()) {
      await new Promise((r) => window.setTimeout(r, POLL_MS));
      const doc = frame.contentDocument;
      const main = doc?.querySelector('main');
      if (!doc || !main) continue;
      if (!doc.getElementById('tandem-sync-style')) {
        // Le colonne laterali (persone, annunci) non fanno parte del profilo.
        const style = doc.createElement('style');
        style.id = 'tandem-sync-style';
        style.textContent = 'aside { display: none !important; }';
        doc.head?.append(style);
      }
      (doc.querySelector('main#workspace') ?? doc.scrollingElement)?.scrollBy(0, 4000);
      text = main.innerText ?? '';
      if (text.length === last && main.querySelector('h1, h2')) {
        if (++stable >= STABLE_POLLS) break;
      } else stable = 0;
      last = text.length;
    }
    return cleanSectionText(text);
  } finally {
    frame.remove();
  }
}

/**
 * Importa il proprio profilo LinkedIn: intestazione e «Informazioni» dalla
 * pagina, poi le pagine di dettaglio linkate (esperienze, formazione,
 * competenze…), una alla volta. Solo su richiesta, solo sul proprio profilo.
 */
export class ProfileSync {
  private cancelled = false;
  running = false;
  progress: SyncProgress | null = null;

  cancel(): void {
    this.cancelled = true;
  }

  async run(onProgress: (p: SyncProgress) => void): Promise<LinkedInProfileData> {
    if (this.running) throw new Error('busy');
    this.running = true;
    this.cancelled = false;
    try {
      const edit = document.querySelector<HTMLAnchorElement>('main a[href*="/edit/intro"]');
      const path = /^(\/in\/[^/]+)/.exec(new URL(edit?.href ?? location.href, location.origin).pathname)?.[1];
      if (!path) throw new Error('not-own-profile');
      const key = decodeURIComponent(path).toLowerCase();
      const intro = readIntro();
      const about = readAbout();
      const slugs = detailSlugsFrom([...document.querySelectorAll<HTMLAnchorElement>('main a[href*="/details/"]')].map((a) => a.getAttribute('href') ?? ''));
      // Esperienze e formazione ci sono quasi sempre, anche quando la pagina non le linka.
      for (const s of ['experience', 'education'] as const) if (!slugs.includes(s)) slugs.unshift(s);
      const sections: LinkedInProfileData['sections'] = {};
      for (let i = 0; i < slugs.length; i++) {
        if (this.cancelled) throw new Error('cancelled');
        this.progress = { done: i, total: slugs.length, slug: slugs[i]! };
        onProgress(this.progress);
        const text = await readDetail(slugs[i]!, path, () => this.cancelled);
        // Solo l'intestazione (sezione vuota): non serve conservarla.
        if (text.split('\n').length > 1) sections[slugs[i]!] = text;
      }
      this.progress = { done: slugs.length, total: slugs.length, slug: null };
      onProgress(this.progress);
      const data: LinkedInProfileData = { key, url: `https://www.linkedin.com${path}/`, syncedAt: Date.now(), ...intro, about, sections };
      const all = await linkedinProfilesItem.getValue();
      await linkedinProfilesItem.setValue({ ...all, [key]: data });
      return data;
    } finally {
      this.running = false;
      this.progress = null;
    }
  }
}
