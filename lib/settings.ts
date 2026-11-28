import { storage } from 'wxt/utils/storage';
import { t } from './i18n';
import { newProfile, normalizeProfile, type Profile } from './profiles';
import type { SelectorOverrides } from '@/entrypoints/linkedin.content/selectors';

export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'custom' | 'claudeCode';

export interface ProviderConfig {
  /** Popolata solo a runtime da `secretsItem`: non viene salvata in `settings`. */
  apiKey: string;
  model: string;
  /** Solo per `custom` (endpoint compatibile OpenAI). */
  baseUrl?: string;
}

export type StoredProviderConfig = Omit<ProviderConfig, 'apiKey'>;

export interface Settings {
  activeProvider: ProviderId;
  providers: Record<ProviderId, StoredProviderConfig>;
  batchSize: number;
  /** manual: i post vengono solo raccolti e l'utente sceglie cosa analizzare. auto: analisi appena letti. */
  analysisMode: 'manual' | 'auto';
  /** Badge animati sulle card dei post catturati (modificano il DOM di LinkedIn). */
  pageBadges: boolean;
  /** Colonna destra di LinkedIn: sempre visibile, nascosta con il pannello Tandem aperto, o sempre nascosta. */
  rightRail: 'show' | 'panel' | 'hide';
  /** Curriculum generato dal profilo LinkedIn importato: stile scritto dall'utente (prompt) e lingua. */
  cv: { style: string; language: string };
  /** Risposte passate da mostrare al modello per ogni post (0 = nessuna). */
  examplesPerPost: number;
  /** Ricerca semantica (RAG locale) sugli esempi: opzionale, con ripiego sulla lessicale. */
  memory: MemorySettings;
  /** Immagini dei post inviate al modello (multimodale): spento di default, costa token. */
  images: { send: boolean; perPost: number };
  /** Ore dopo cui i post raccolti e mai analizzati vengono eliminati (0 = mai). */
  collectedTtlHours: number;
  /** Lingua dell'interfaccia: "auto" segue il browser. */
  uiLanguage: string;
  activeProfileId: string;
  autoscroll: { maxPosts: number; maxMinutes: number; minDelaySec: number; maxDelaySec: number };
  filters: { skipPromoted: boolean; minChars: number; blockedAuthors: string[] };
}

export type EmbedBackend = 'transformers' | 'ollama';
export interface MemorySettings {
  rag: boolean;
  backend: EmbedBackend;
  /** Modello transformers.js (Hugging Face, ONNX). */
  transformersModel: string;
  /** Modello di embedding Ollama (usa il base URL del provider locale). */
  ollamaModel: string;
  /** Sintesi AI del profilo aggiornata da sola (al massimo una volta al giorno, con 10 novità). */
  autoSynthesis: boolean;
}

export const DEFAULT_MEMORY: MemorySettings = {
  rag: false,
  backend: 'transformers',
  transformersModel: 'Xenova/multilingual-e5-small',
  ollamaModel: 'nomic-embed-text',
  autoSynthesis: false,
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  get custom() {
    return t('common.provider.custom');
  },
  get claudeCode() {
    return t('common.provider.claudeCode');
  },
};

/** Provider che non usano una API key. */
export const KEYLESS_PROVIDERS: ProviderId[] = ['custom', 'claudeCode'];

export const PROVIDER_MODELS: Record<ProviderId, string[]> = {
  anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
  openai: [],
  gemini: [],
  openrouter: [],
  custom: [],
  // Alias della CLI claude: vuoto = modello predefinito della CLI.
  claudeCode: ['sonnet', 'opus', 'haiku', 'fable'],
};

// ID fisso: il fallback deve coincidere in tutti i contesti (background, UI).
const defaultProfile: Profile = { ...newProfile('Personale'), id: 'default' };

export const DEFAULT_SETTINGS: Settings = {
  activeProvider: 'anthropic',
  providers: {
    anthropic: { model: 'claude-opus-5-5' },
    openai: { model: '' },
    gemini: { model: '' },
    openrouter: { model: '' },
    custom: { model: '', baseUrl: 'http://localhost:11434/v1' },
    claudeCode: { model: 'sonnet' },
  },
  batchSize: 6,
  analysisMode: 'manual',
  pageBadges: true,
  rightRail: 'show',
  cv: { style: '', language: 'auto' },
  examplesPerPost: 3,
  memory: DEFAULT_MEMORY,
  uiLanguage: 'auto',
  images: { send: false, perPost: 2 },
  collectedTtlHours: 24,
  activeProfileId: defaultProfile.id,
  autoscroll: { maxPosts: 40, maxMinutes: 10, minDelaySec: 2, maxDelaySec: 6 },
  filters: { skipPromoted: true, minChars: 40, blockedAuthors: [] },
};

/** Impostazioni (senza chiavi): solo storage.local, mai sync. */
export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
  version: 11,
  migrations: {
    // v2: provider "Claude Code (locale)"; aggiunge i provider mancanti con i default.
    2: (old: Settings): Settings => ({ ...old, providers: { ...DEFAULT_SETTINGS.providers, ...old.providers } }),
    // v3: raccolta manuale come default, per non consumare richieste senza volerlo.
    3: (old: Settings): Settings => ({ ...old, analysisMode: old.analysisMode ?? 'manual' }),
    // v4: badge in pagina, attivi di default.
    4: (old: Settings): Settings => ({ ...old, pageBadges: old.pageBadges ?? true }),
    // v5: esempi per post dalla memoria personale.
    5: (old: Settings): Settings => ({ ...old, examplesPerPost: old.examplesPerPost ?? 3 }),
    // v6: ricerca semantica opzionale (spenta di default).
    6: (old: Settings): Settings => ({ ...old, memory: { ...DEFAULT_MEMORY, ...old.memory } }),
    // v7: lingua dell'interfaccia (segue il browser).
    7: (old: Settings): Settings => ({ ...old, uiLanguage: old.uiLanguage ?? 'auto' }),
    // v8: invio delle immagini dei post al modello (spento).
    8: (old: Settings): Settings => ({ ...old, images: old.images ?? { send: false, perPost: 2 } }),
    // v9: pulizia automatica dei raccolti non analizzati dopo 24 ore.
    9: (old: Settings): Settings => ({ ...old, collectedTtlHours: old.collectedTtlHours ?? 24 }),
    // v10: colonna destra di LinkedIn sempre visibile (si può nascondere dalle impostazioni).
    10: (old: Settings): Settings => ({ ...old, rightRail: old.rightRail ?? 'show' }),
    // v11: stile del curriculum (vuoto: classico e sobrio).
    11: (old: Settings): Settings => ({ ...old, cv: old.cv ?? { style: '', language: 'auto' } }),
  },
});

/** Stato del modello di embedding locale (download, pronto, errore) e dell'indice. */
export interface EmbedderStatus {
  state: 'idle' | 'loading' | 'ready' | 'indexing' | 'error';
  model?: string;
  loaded?: number;
  total?: number;
  indexed?: number;
  indexTotal?: number;
  error?: string;
  at: number;
}
export const embedderStatusItem = storage.defineItem<EmbedderStatus>('local:embedderStatus', { fallback: { state: 'idle', at: 0 } });

export const profilesItem = storage.defineItem<Profile[]>('local:profiles', {
  fallback: [defaultProfile],
});

/** API key, separate dalle impostazioni: le legge solo il background (e le options per modificarle). */
export const secretsItem = storage.defineItem<Partial<Record<ProviderId, string>>>('local:secrets', {
  fallback: {},
});

/** Configurazione completa di un provider, con la chiave. Da usare solo fuori dal content script. */
export async function getProviderConfig(id: ProviderId): Promise<ProviderConfig> {
  const [settings, secrets] = await Promise.all([settingsItem.getValue(), secretsItem.getValue()]);
  return { ...settings.providers[id], apiKey: secrets[id] ?? '' };
}

/** Stato scritto solo dal background. */
export interface RuntimeStatus {
  seen: number;
  queued: number;
  analyzing: number;
  lastError: string | null;
  /** L'errore è temporaneo e la coda riprova da sola (banner ambra invece che rosso). */
  retrying?: boolean;
}

export const statusItem = storage.defineItem<RuntimeStatus>('local:status', {
  fallback: { seen: 0, queued: 0, analyzing: 0, lastError: null },
});

/** Stato dell'auto-scroll, scritto solo dal content script. */
export const autoscrollStateItem = storage.defineItem<'off' | 'running'>('local:autoscrollState', {
  fallback: 'off',
});

/** Contatore incrementato a ogni modifica del DB, osservato dalla UI. */
export const dbVersionItem = storage.defineItem<number>('local:dbVersion', { fallback: 0 });

export async function getActiveProfile(): Promise<Profile> {
  const [settings, profiles] = await Promise.all([settingsItem.getValue(), profilesItem.getValue()]);
  return normalizeProfile(profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0] ?? defaultProfile);
}

/** Selettori impostati dall'utente col picker visuale (null = default). */
export const selectorOverridesItem = storage.defineItem<SelectorOverrides | null>('local:selectorOverrides', {
  fallback: null,
});

/** Salute del riconoscimento post, scritta dal content script. */
export interface SelectorHealth {
  state: 'ok' | 'broken' | 'unknown';
  /** Card candidate viste / post estratti nell'ultima finestra di controllo. */
  candidates: number;
  extracted: number;
  checkedAt: number;
}

export const selectorHealthItem = storage.defineItem<SelectorHealth>('local:selectorHealth', {
  fallback: { state: 'unknown', candidates: 0, extracted: 0, checkedAt: 0 },
});
