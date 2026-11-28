import { storage } from 'wxt/utils/storage';

/** Una versione della persona: chi l'ha scritta, quando e (per l'AI) cosa ha cambiato. */
export interface PersonaVersion {
  at: number;
  by: 'user' | 'ai';
  text: string;
  summary?: string;
}

/** Ultime versioni per profilo, per vedere cosa è cambiato e tornare indietro. Modulo leggero (anche per le pagine). */
export const personaHistoryItem = storage.defineItem<Record<string, PersonaVersion[]>>('local:personaHistory', { fallback: {} });

export const MAX_PERSONA_VERSIONS = 12;

/** Aggiunge una versione (la più recente in testa), senza doppioni consecutivi. */
export function addVersion(list: PersonaVersion[], v: PersonaVersion, max = MAX_PERSONA_VERSIONS): PersonaVersion[] {
  if (list[0]?.text === v.text) return list;
  return [v, ...list].slice(0, max);
}

/** Bozza iniziale: sezioni da riempire, scritte nella lingua dell'interfaccia dai chiamanti. */
export const PERSONA_SECTIONS = ['about', 'interests', 'voice', 'avoid', 'notes'] as const;
