import { z } from 'zod';
import { t } from './i18n';

export const GOALS = ['lead e visibilità', 'employer branding', 'networking', 'thought leadership'] as const;

/** Chi è chi nel feed: guida le priorità dell'analisi (amplificare colleghi, curare i lead, gestire i competitor). */
export const RelationsSchema = z.object({
  /** Nomi (e varianti) della propria azienda, cercati nella headline dell'autore. */
  myCompany: z.array(z.string()).default([]),
  /** Colleghi per nome, anche se la headline non cita l'azienda. */
  colleagues: z.array(z.string()).default([]),
  competitors: z.array(z.string()).default([]),
  /** Clienti ideali: aziende specifiche, ruoli e settori. */
  targetCompanies: z.array(z.string()).default([]),
  targetRoles: z.array(z.string()).default([]),
  targetIndustries: z.array(z.string()).default([]),
  /** Persone da seguire con attenzione (partner, influencer, prospect caldi). */
  watchlist: z.array(z.string()).default([]),
  /**
   * Persone etichettate a mano (dalla toolbar sull'avatar), per URL del profilo
   * normalizzato (vedi `personKey`). Vincono sulle regole: `none` toglie l'etichetta.
   */
  people: z.record(z.string(), z.object({ name: z.string(), kind: z.enum(['colleague', 'competitor', 'watch', 'lead', 'none']), at: z.number().default(0) })).default({}),
  /** Regole di ingaggio. */
  amplifyColleagues: z.boolean().default(true),
  noRepostCompetitors: z.boolean().default(true),
});

export type Relations = z.infer<typeof RelationsSchema>;

export const ProfileSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  about: z.string().default(''),
  topics: z.array(z.string()).default([]),
  goal: z.string().default(GOALS[0]),
  tone: z.string().default('competente e cordiale'),
  language: z.string().default('it'),
  avoid: z.string().default(''),
  examples: z.array(z.string()).default([]),
  minRelevance: z.number().min(0).max(100).default(60),
  relations: RelationsSchema.default(RelationsSchema.parse({})),
  /**
   * User persona in Markdown: chi è l'utente, cosa gli interessa, come scrive.
   * La scrive l'utente e la rifinisce l'AI (vedi lib/persona.ts).
   */
  persona: z.string().default(''),
  /** L'AI può aggiornare la persona da sola (al massimo una volta al giorno). */
  personaAuto: z.boolean().default(true),
  personaUpdatedAt: z.number().default(0),
  personaUpdatedBy: z.enum(['user', 'ai']).nullable().default(null),
  /** Come parlare a ciascuna relazione (es. lead: «domande tecniche, mai vendere»). Vuoto = tono generale. */
  toneByRelation: z
    .object({ lead: z.string().default(''), colleague: z.string().default(''), competitor: z.string().default(''), watch: z.string().default('') })
    .default({ lead: '', colleague: '', competitor: '', watch: '' }),
  /** Frasi ed espressioni tipiche dell'utente (da usare quando vengono naturali) e da non usare mai. */
  phrasesUse: z.array(z.string()).default([]),
  phrasesAvoid: z.array(z.string()).default([]),
});

export type Profile = z.infer<typeof ProfileSchema>;

/** Profili salvati prima dell'aggiunta di nuovi campi: completa i default. */
export function normalizeProfile(p: unknown): Profile {
  const parsed = ProfileSchema.safeParse(p);
  if (parsed.success) return parsed.data;
  // Dati parziali o non validi (es. nome vuoto): mai bloccare l'analisi, si completano i default.
  const raw = (p ?? {}) as Partial<Profile>;
  const base = ProfileSchema.parse({ id: raw.id || 'default', name: raw.name || 'Profilo' });
  return { ...base, ...raw, name: raw.name || base.name, relations: { ...base.relations, ...(raw.relations ?? {}) }, toneByRelation: { ...base.toneByRelation, ...(raw.toneByRelation ?? {}) } } as Profile;
}

export function newProfile(name: string): Profile {
  return ProfileSchema.parse({ id: crypto.randomUUID(), name });
}

/** Lingua delle proposte dell'AI. I nomi delle lingue restano nella lingua stessa; «auto» segue la lingua corrente (getter). */
export const LANGUAGES: Record<string, string> = {
  it: 'Italiano',
  en: 'English',
  get auto() {
    return t('options.outputLanguage.auto');
  },
};
