import { storage } from 'wxt/utils/storage';

/** Pagine di dettaglio del profilo che Tandem legge (slug di /in/<tu>/details/<slug>/). */
export const DETAIL_SLUGS = [
  'experience',
  'education',
  'certifications',
  'projects',
  'skills',
  'volunteering-experiences',
  'publications',
  'courses',
  'honors',
  'languages',
  'organizations',
  'patents',
  'test-scores',
] as const;
export type DetailSlug = (typeof DETAIL_SLUGS)[number];

/** Testo massimo conservato per sezione: abbastanza per un CV, non per riempire lo storage. */
export const SECTION_MAX = 12_000;

/** Il profilo LinkedIn dell'utente come lo vede nella sua pagina, importato su richiesta. */
export interface LinkedInProfileData {
  /** /in/<slug> normalizzato: chiave dell'account LinkedIn. */
  key: string;
  url: string;
  syncedAt: number;
  name: string;
  headline: string;
  location: string;
  about: string;
  /** Testo pulito di ogni pagina di dettaglio letta. */
  sections: Partial<Record<DetailSlug, string>>;
}

/**
 * Profili importati, per account LinkedIn (non per profilo Tandem: cambiare
 * profilo in Tandem non fa perdere l'importazione). L'ultimo importato è il corrente.
 */
export const linkedinProfilesItem = storage.defineItem<Record<string, LinkedInProfileData>>('local:linkedinProfiles', { fallback: {} });

/** Il profilo importato più di recente, se c'è. */
export async function currentLinkedInProfile(): Promise<LinkedInProfileData | null> {
  const all = await linkedinProfilesItem.getValue();
  return Object.values(all ?? {}).sort((a, b) => b.syncedAt - a.syncedAt)[0] ?? null;
}

/**
 * Pulisce il testo di una pagina di LinkedIn: righe vuote via, spazi
 * normalizzati, righe ripetute di seguito (LinkedIn duplica i testi per
 * l'accessibilità) tolte, pulsanti noti scartati.
 */
export function cleanSectionText(raw: string, max = SECTION_MAX): string {
  const NOISE = /^(mostra (tutto|tutte|altro|di più|meno)|show (all|more|less)|vedi tutto|see all|…\s*altro|… more|modifica|edit|aggiungi|add|tutto|all)$/i;
  const out: string[] = [];
  for (const line of raw.split('\n')) {
    const l = line.replace(/\s+/g, ' ').trim();
    if (!l || NOISE.test(l)) continue;
    if (out[out.length - 1] === l) continue;
    out.push(l);
  }
  return out.join('\n').slice(0, max);
}

/** Slug delle pagine di dettaglio linkate dal profilo, solo tra quelle note e senza duplicati. */
export function detailSlugsFrom(hrefs: string[]): DetailSlug[] {
  const found = new Set<DetailSlug>();
  for (const href of hrefs) {
    const m = /\/details\/([a-z-]+)/.exec(href.split('?')[0] ?? '');
    let slug = m?.[1];
    // LinkedIn usa entrambe le grafie per il volontariato.
    if (slug === 'volunteer-experiences') slug = 'volunteering-experiences';
    if (slug && (DETAIL_SLUGS as readonly string[]).includes(slug)) found.add(slug as DetailSlug);
  }
  return DETAIL_SLUGS.filter((s) => found.has(s));
}

/**
 * Riassunto breve del profilo importato, per i prompt che non sono il CV
 * (persona, idee per i post): poche righe, testo trattato come dati.
 */
export function profileDigest(p: LinkedInProfileData | null, max = 1500): string {
  if (!p) return '';
  const firstLines = (s: string | undefined, n: number) => (s ?? '').split('\n').slice(0, n).join(' · ');
  const parts = [
    `${p.name}${p.headline ? ` — ${p.headline}` : ''}${p.location ? ` (${p.location})` : ''}`,
    p.about ? `About: ${p.about.replace(/\s+/g, ' ').slice(0, 500)}` : '',
    p.sections.experience ? `Experience: ${firstLines(p.sections.experience, 14)}` : '',
    p.sections.skills ? `Skills: ${firstLines(p.sections.skills, 25)}` : '',
  ].filter(Boolean);
  return parts.join('\n').slice(0, max);
}
