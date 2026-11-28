import { t } from './i18n';

export const GOALS = ['lead e visibilità', 'employer branding', 'networking', 'thought leadership'] as const;

export type PersonTagKind = 'colleague' | 'competitor' | 'watch' | 'lead' | 'none';

/** Chi è chi nel feed: guida le priorità dell'analisi (amplificare colleghi, curare i lead, gestire i competitor). */
export interface Relations {
  /** Nomi (e varianti) della propria azienda, cercati nella headline dell'autore. */
  myCompany: string[];
  /** Colleghi per nome, anche se la headline non cita l'azienda. */
  colleagues: string[];
  competitors: string[];
  /** Clienti ideali: aziende specifiche, ruoli e settori. */
  targetCompanies: string[];
  targetRoles: string[];
  targetIndustries: string[];
  /** Persone da seguire con attenzione (partner, influencer, prospect caldi). */
  watchlist: string[];
  /**
   * Persone etichettate a mano (dalla toolbar sull'avatar), per URL del profilo
   * normalizzato (vedi `personKey`). Vincono sulle regole: `none` toglie l'etichetta.
   */
  people: Record<string, { name: string; kind: PersonTagKind; at: number }>;
  /** Regole di ingaggio. */
  amplifyColleagues: boolean;
  noRepostCompetitors: boolean;
}

export interface Profile {
  id: string;
  name: string;
  about: string;
  topics: string[];
  goal: string;
  tone: string;
  language: string;
  avoid: string;
  examples: string[];
  minRelevance: number;
  relations: Relations;
  /**
   * User persona in Markdown: chi è l'utente, cosa gli interessa, come scrive.
   * La scrive l'utente e la rifinisce l'AI (vedi lib/persona.ts).
   */
  persona: string;
  /** L'AI può aggiornare la persona da sola (al massimo una volta al giorno). */
  personaAuto: boolean;
  personaUpdatedAt: number;
  personaUpdatedBy: 'user' | 'ai' | null;
  /** Come parlare a ciascuna relazione (es. lead: «domande tecniche, mai vendere»). Vuoto = tono generale. */
  toneByRelation: { lead: string; colleague: string; competitor: string; watch: string };
  /** Frasi ed espressioni tipiche dell'utente (da usare quando vengono naturali) e da non usare mai. */
  phrasesUse: string[];
  phrasesAvoid: string[];
}

/*
 * Default e normalizzazione scritti a mano (niente zod): questo modulo entra
 * anche nel content script di LinkedIn, che deve restare leggero.
 */
const strings = (v: unknown, fallback: string[] = []): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const PERSON_KINDS = new Set<PersonTagKind>(['colleague', 'competitor', 'watch', 'lead', 'none']);

function normalizeRelations(input: unknown): Relations {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const people: Relations['people'] = {};
  if (r.people && typeof r.people === 'object') {
    for (const [key, v] of Object.entries(r.people as Record<string, unknown>)) {
      const p = (v ?? {}) as Record<string, unknown>;
      if (typeof p.name === 'string' && PERSON_KINDS.has(p.kind as PersonTagKind)) people[key] = { name: p.name, kind: p.kind as PersonTagKind, at: num(p.at, 0) };
    }
  }
  return {
    myCompany: strings(r.myCompany),
    colleagues: strings(r.colleagues),
    competitors: strings(r.competitors),
    targetCompanies: strings(r.targetCompanies),
    targetRoles: strings(r.targetRoles),
    targetIndustries: strings(r.targetIndustries),
    watchlist: strings(r.watchlist),
    people,
    amplifyColleagues: bool(r.amplifyColleagues, true),
    noRepostCompetitors: bool(r.noRepostCompetitors, true),
  };
}

/** Relazioni con i default (stessa interfaccia di prima: `RelationsSchema.parse({...})`). */
export const RelationsSchema = { parse: (input?: Partial<Relations>): Relations => normalizeRelations(input) };

/** Profili salvati prima dell'aggiunta di nuovi campi, o dati parziali: completa i default, mai errori. */
export function normalizeProfile(p: unknown): Profile {
  const r = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  const tone = (r.toneByRelation && typeof r.toneByRelation === 'object' ? r.toneByRelation : {}) as Record<string, unknown>;
  const by = r.personaUpdatedBy;
  return {
    id: str(r.id, '') || 'default',
    name: str(r.name, '') || 'Profilo',
    about: str(r.about, ''),
    topics: strings(r.topics),
    goal: str(r.goal, GOALS[0]),
    tone: str(r.tone, 'competente e cordiale'),
    language: str(r.language, 'it'),
    avoid: str(r.avoid, ''),
    examples: strings(r.examples),
    minRelevance: Math.max(0, Math.min(100, num(r.minRelevance, 60))),
    relations: normalizeRelations(r.relations),
    persona: str(r.persona, ''),
    personaAuto: bool(r.personaAuto, true),
    personaUpdatedAt: num(r.personaUpdatedAt, 0),
    personaUpdatedBy: by === 'user' || by === 'ai' ? by : null,
    toneByRelation: { lead: str(tone.lead, ''), colleague: str(tone.colleague, ''), competitor: str(tone.competitor, ''), watch: str(tone.watch, '') },
    phrasesUse: strings(r.phrasesUse),
    phrasesAvoid: strings(r.phrasesAvoid),
  };
}

export function newProfile(name: string): Profile {
  return normalizeProfile({ id: crypto.randomUUID(), name });
}

/** Lingua delle proposte dell'AI. I nomi delle lingue restano nella lingua stessa; «auto» segue la lingua corrente (getter). */
export const LANGUAGES: Record<string, string> = {
  it: 'Italiano',
  en: 'English',
  get auto() {
    return t('options.outputLanguage.auto');
  },
};
