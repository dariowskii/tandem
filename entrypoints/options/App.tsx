import { ArrowDownToLine, Brain, Check, Filter, Lock, Plug, Plus, Star, Trash2, User, X } from 'lucide-react';
import { deleteInteraction, listInteractions, putInteraction } from '@/lib/memory/store';
import { interactionWeight } from '@/lib/memory/score';
import type { Interaction, Origin } from '@/lib/memory/types';
import { dbVersionItem } from '@/lib/settings';
import { RELATIONSHIP_LABELS } from '@/lib/relationships';
import logoUrl from '@/assets/logo.svg';
import { useEffect, useState } from 'react';
import { clearAll } from '@/lib/db';
import { GOALS, LANGUAGES, newProfile, normalizeProfile, type Profile, type Relations } from '@/lib/profiles';
import { createProvider } from '@/lib/providers';
import { backoffItem, inflightItem, queueItem, queueLogItem, resetBackoff } from '@/lib/queue';
import { sendToBackground } from '@/lib/messaging';
import {
  PROVIDER_LABELS,
  PROVIDER_MODELS,
  profilesItem,
  secretsItem,
  selectorOverridesItem,
  settingsItem,
  statusItem,
  type ProviderId,
  type Settings,
} from '@/lib/settings';
import { btn, input, useStorageItem } from '@/lib/ui';
import { ensureNativeMessaging } from '@/lib/ui';
import { MemorySettings } from './MemorySettings';
import { LANGUAGES as UI_LANGUAGES, t } from '@/lib/i18n';

type Section = 'providers' | 'profiles' | 'memory' | 'autoscroll' | 'filters' | 'privacy';
const SECTIONS: { id: Section; label: string; icon: typeof Plug }[] = [
  { id: 'providers', label: 'Provider AI', icon: Plug },
  { id: 'profiles', label: 'Profili', icon: User },
  { id: 'memory', label: 'Memoria', icon: Brain },
  { id: 'autoscroll', label: 'Auto-scroll', icon: ArrowDownToLine },
  { id: 'filters', label: 'Filtri', icon: Filter },
  { id: 'privacy', label: 'Privacy e dati', icon: Lock },
];

const REQUIRED_ORIGINS = [
  'https://www.linkedin.com/*',
  'https://api.anthropic.com/*',
  'https://api.openai.com/*',
  'https://generativelanguage.googleapis.com/*',
  'https://openrouter.ai/*',
];

const label = 'flex flex-col gap-1 text-[13px]';
const hint = 'text-neutral-500';

export default function App() {
  const [settings, setSettings] = useStorageItem(settingsItem);
  const [profiles, setProfiles] = useStorageItem(profilesItem);
  // #answers era la vecchia sezione «Risposte salvate», ora dentro Memoria.
  const initial = (location.hash.slice(1) === 'answers' ? 'memory' : location.hash.slice(1)) as Section;
  const [section, setSection] = useState<Section>(SECTIONS.some((x) => x.id === initial) ? initial : 'providers');
  const [missingPerms, setMissingPerms] = useState(false);

  useEffect(() => {
    void browser.permissions.contains({ origins: REQUIRED_ORIGINS }).then((ok) => setMissingPerms(!ok));
  }, []);

  if (!settings || !profiles) return null;

  return (
    <div className="mx-auto flex max-w-4xl gap-0 px-6 py-8 text-sm">
      <nav className="sticky top-8 flex h-fit w-52 shrink-0 flex-col gap-0.5 rounded-lg bg-white p-2 shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900">
        <div className="mb-2 flex items-center gap-2 px-2 py-1.5 font-semibold">
          <img src={logoUrl} alt="" className="h-6 w-6 rounded-md" /> Tandem
        </div>
        <label className="mb-2 flex flex-col gap-1 px-2 text-xs text-neutral-500">
          {t('options.language.label')}
          <select
            className={`${input} py-1 text-[13px]`}
            value={settings.uiLanguage ?? 'auto'}
            onChange={(e) => void setSettings({ ...settings, uiLanguage: e.target.value })}
          >
            <option value="auto">{t('options.language.auto')}</option>
            {UI_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        {SECTIONS.map(({ id, label: l, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`relative flex items-center gap-2 rounded-md px-3 py-2 text-left transition-colors ${section === id ? 'bg-sky-50 font-semibold text-sky-700 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-sky-600 dark:bg-sky-300/10 dark:text-sky-300' : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'}`}
          >
            <Icon size={15} /> {l}
          </button>
        ))}
      </nav>
      <main className="flex min-w-0 flex-1 flex-col gap-4 pl-6">
        {missingPerms && (
          <div className="flex items-center gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <span className="flex-1">Tandem deve poter leggere il feed LinkedIn e contattare i provider AI.</span>
            <button
              className={btn}
              onClick={() => void browser.permissions.request({ origins: REQUIRED_ORIGINS }).then((ok) => setMissingPerms(!ok))}
            >
              Concedi permessi
            </button>
          </div>
        )}
        {section === 'providers' && <Providers settings={settings} save={setSettings} />}
        {section === 'profiles' && <Profiles profiles={profiles} save={setProfiles} settings={settings} saveSettings={setSettings} />}
        {section === 'memory' && (
          <>
            <Title sub="Tutto ciò che Tandem impara da te resta in questo browser. Da qui scegli quanto usarlo e come cercarlo.">Memoria</Title>
            <MemorySettings settings={settings} save={setSettings} />
            <Answers profiles={profiles} />
          </>
        )}
        {section === 'autoscroll' && <AutoscrollSection settings={settings} save={setSettings} />}
        {section === 'filters' && <Filters settings={settings} save={setSettings} />}
        {section === 'privacy' && <Privacy />}
      </main>
    </div>
  );
}

function Title({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div>
      <h1 className="text-base font-medium">{children}</h1>
      {sub && <p className="mt-1 text-[13px] text-neutral-500">{sub}</p>}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      {children}
    </div>
  );
}

type SaveSettings = (s: Settings) => Promise<void>;

function Providers({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const [secrets, setSecrets] = useStorageItem(secretsItem);
  const [selected, setSelected] = useState<ProviderId>(settings.activeProvider);
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'error'; msg?: string }>({ state: 'idle' });
  const config = settings.providers[selected];
  const update = (patch: Partial<typeof config>) =>
    save({ ...settings, providers: { ...settings.providers, [selected]: { ...config, ...patch } } });
  const apiKey = secrets?.[selected] ?? '';
  const configured = (id: ProviderId) =>
    id === 'custom' ? !!settings.providers.custom?.model : id === 'claudeCode' ? false : !!secrets?.[id];

  /** Il permesso nativeMessaging va chiesto durante un click dell'utente. */
  const ensureNativePermission = async () => {
    if (selected !== 'claudeCode') return true;
    return ensureNativeMessaging();
  };

  const runTest = async () => {
    setTest({ state: 'running' });
    const t0 = performance.now();
    try {
      if (!(await ensureNativePermission())) throw new Error('Permesso "native messaging" negato');
      if (selected === 'custom' && config.baseUrl) {
        // Pattern senza porta: copre qualsiasi porta ed è un sottoinsieme degli optional_host_permissions.
        const u = new URL(config.baseUrl);
        const origin = `${u.protocol}//${u.hostname}/*`;
        const granted = await browser.permissions.request({ origins: [origin] });
        if (!granted) throw new Error(`Permesso negato per ${origin}`);
      }
      await createProvider(selected, { ...config, apiKey }).testConnection();
      setTest({ state: 'ok', msg: `Connesso · ${((performance.now() - t0) / 1000).toFixed(1)} s` });
    } catch (err) {
      setTest({ state: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <>
      <Title sub="Le chiavi restano in questo browser e vengono usate solo per chiamare il provider scelto.">Provider AI</Title>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2 text-[13px]">
        {(Object.keys(PROVIDER_LABELS) as ProviderId[]).map((id) => (
          <button
            key={id}
            onClick={() => {
              setSelected(id);
              setTest({ state: 'idle' });
            }}
            className={`rounded-md px-3 py-2 text-left ${selected === id ? 'border-2 border-sky-500' : 'border border-neutral-200 dark:border-neutral-800'}`}
          >
            <div className="font-medium">{PROVIDER_LABELS[id]}</div>
            <div className={`text-xs ${settings.activeProvider === id ? 'text-green-700 dark:text-green-400' : 'text-neutral-500'}`}>
              {settings.activeProvider === id ? 'Attivo' : configured(id) ? 'Configurato' : 'Non configurato'}
            </div>
          </button>
        ))}
      </div>
      <Card>
        {selected === 'custom' && (
          <label className={label}>
            <span className={hint}>Base URL (compatibile OpenAI)</span>
            <input className={input} value={config.baseUrl ?? ''} onChange={(e) => void update({ baseUrl: e.target.value })} placeholder="http://localhost:11434/v1" />
            <span className={`${hint} text-xs`}>
              Per Ollama avvialo con <code>OLLAMA_ORIGINS=chrome-extension://*,moz-extension://*</code>.
            </span>
          </label>
        )}
        {selected === 'claudeCode' ? (
          <ClaudeCodeSetup />
        ) : (
          <label className={label}>
            <span className={hint}>API key{selected === 'custom' ? ' (opzionale)' : ''}</span>
            <input className={input} type="password" autoComplete="off" value={apiKey} onChange={(e) => void setSecrets({ ...secrets, [selected]: e.target.value.trim() })} />
          </label>
        )}
        <div className="flex gap-3">
          <label className={`${label} flex-1`}>
            <span className={hint}>Modello</span>
            <input className={input} list={`models-${selected}`} value={config.model} onChange={(e) => void update({ model: e.target.value.trim() })} placeholder={selected === 'claudeCode' ? 'predefinito della CLI' : 'ID del modello'} />
            <datalist id={`models-${selected}`}>
              {PROVIDER_MODELS[selected].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <label className={`${label} w-36`}>
            <span className={hint}>Post per batch</span>
            <input
              className={input}
              type="number"
              min={1}
              max={15}
              value={settings.batchSize}
              onChange={(e) => void save({ ...settings, batchSize: Math.max(1, Math.min(15, Number(e.target.value) || 1)) })}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button className={btn} onClick={() => void runTest()} disabled={test.state === 'running'}>
            <Plug size={13} /> {test.state === 'running' ? 'Verifica…' : 'Test connessione'}
          </button>
          {settings.activeProvider !== selected && (
            <button
              className={btn}
              onClick={async () => {
                if (!(await ensureNativePermission())) return;
                await save({ ...settings, activeProvider: selected });
                await resetBackoff();
              }}
            >
              <Check size={13} /> Usa questo provider
            </button>
          )}
          {test.msg && <span className={test.state === 'ok' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>{test.msg}</span>}
        </div>
      </Card>
    </>
  );
}

function ClaudeCodeSetup() {
  return (
    <div className="flex flex-col gap-2.5 text-[13px]">
      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
        Usa il tuo login di Claude Code tramite la CLI <code>claude</code> installata su questo computer. Solo per uso personale e a tuo
        rischio: l’uso headless consuma il credito programmatico dell’abbonamento e non è chiaro se le regole di Anthropic consentano un
        wrapper come questo. Più lento delle API: ogni batch avvia un processo.
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-neutral-600 dark:text-neutral-400">
        <li>
          Verifica che <code>claude</code> funzioni nel terminale e che tu abbia fatto il login.
        </li>
        <li>
          Dalla cartella del progetto esegui <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">npm run install-host</code>.
          Registra l’host per Chrome, Dia, Arc, Edge, Brave e Firefox.
        </li>
        <li>Riavvia il browser, poi premi «Test connessione» e concedi il permesso.</li>
      </ol>
      <p className="text-xs text-neutral-500">
        La CLI gira senza strumenti (nessun comando, file o web), in una cartella temporanea vuota e ignorando le tue impostazioni e i tuoi hook.
      </p>
    </div>
  );
}

function ChipInput({
  values,
  onChange,
  placeholder,
  tint = 'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-200',
}: {
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  tint?: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    // Si possono incollare più voci separate da virgola.
    const items = draft.split(',').map((x) => x.trim()).filter((x) => x && !values.includes(x));
    if (items.length) onChange([...values, ...items]);
    setDraft('');
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((t) => (
        <span key={t} className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 ${tint}`}>
          {t}
          <button aria-label={`Rimuovi ${t}`} onClick={() => onChange(values.filter((x) => x !== t))}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="min-w-48 flex-1 rounded border border-dashed border-neutral-300 bg-transparent px-2 py-0.5 outline-none dark:border-neutral-700"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

function RelationsEditor({ relations, onChange }: { relations: Relations; onChange: (r: Relations) => void }) {
  const set = (patch: Partial<Relations>) => onChange({ ...relations, ...patch });
  const field = (key: keyof Relations, title: string, placeholder: string, tint?: string, help?: string) => (
    <div className={label}>
      <span className={hint}>{title}</span>
      <ChipInput values={relations[key] as string[]} onChange={(v) => set({ [key]: v } as Partial<Relations>)} placeholder={placeholder} tint={tint} />
      {help && <span className="text-xs text-neutral-500">{help}</span>}
    </div>
  );
  const green = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';
  const rose = 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
  const sky = 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300';
  return (
    <Card>
      <div>
        <div className="text-[13px] font-medium">Chi è chi</div>
        <p className="mt-0.5 text-xs text-neutral-500">
          Confrontato con nome e headline di chi pubblica, prima dell’analisi. I post vengono etichettati come Collega, Competitor, Lead o Da seguire e
          l’AI cambia strategia di conseguenza.
        </p>
      </div>
      {field('myCompany', 'La tua azienda (e varianti del nome)', 'Webion, Webion Srl', green, 'Chi la cita nella headline è un collega.')}
      {field('colleagues', 'Colleghi per nome', 'Mario Rossi', green)}
      {field('competitors', 'Competitor', 'Nome azienda', rose)}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {field('targetRoles', 'Lead: ruoli', 'CTO, Head of IT')}
        {field('targetIndustries', 'Lead: settori', 'Fintech, Manifattura')}
        {field('targetCompanies', 'Lead: aziende target', 'Nome azienda')}
      </div>
      {field('watchlist', 'Persone da seguire', 'Nome e cognome', sky, 'Partner, influencer, prospect caldi: l’AI preferisce commentare.')}
      <div className="flex flex-col gap-1.5 text-[13px]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={relations.amplifyColleagues} onChange={(e) => set({ amplifyColleagues: e.target.checked })} />
          Sostieni sempre i colleghi (ricondividi o reagisci)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={relations.noRepostCompetitors} onChange={(e) => set({ noRepostCompetitors: e.target.checked })} />
          Non ricondividere mai i competitor
        </label>
      </div>
    </Card>
  );
}

function Profiles({
  profiles,
  save,
  settings,
  saveSettings,
}: {
  profiles: Profile[];
  save: (p: Profile[]) => Promise<void>;
  settings: Settings;
  saveSettings: SaveSettings;
}) {
  const [editingId, setEditingId] = useState(settings.activeProfileId);
  const profile = normalizeProfile(profiles.find((p) => p.id === editingId) ?? profiles[0]!);
  const [topic, setTopic] = useState('');
  const update = (patch: Partial<Profile>) => save(profiles.map((p) => (p.id === profile.id ? { ...p, ...patch } : p)));

  const addTopic = () => {
    const t = topic.trim();
    if (t && !profile.topics.includes(t)) void update({ topics: [...profile.topics, t] });
    setTopic('');
  };

  return (
    <>
      <Title sub="Il profilo attivo guida la scelta dei post e il tono delle proposte.">Profili</Title>
      <div className="flex flex-wrap gap-2">
        {profiles.map((p) => (
          <button
            key={p.id}
            onClick={() => setEditingId(p.id)}
            className={`rounded-md px-3 py-1.5 text-[13px] ${p.id === profile.id ? 'border-2 border-sky-500' : 'border border-neutral-200 dark:border-neutral-800'}`}
          >
            {p.name} {settings.activeProfileId === p.id && <span className="text-xs text-green-700 dark:text-green-400">· attivo</span>}
          </button>
        ))}
        <button
          className={btn}
          onClick={() => {
            const p = newProfile('Nuovo profilo');
            void save([...profiles, p]).then(() => setEditingId(p.id));
          }}
        >
          <Plus size={13} /> Nuovo
        </button>
      </div>
      <Card>
        <label className={label}>
          <span className={hint}>Nome</span>
          <input className={input} value={profile.name} onChange={(e) => void update({ name: e.target.value })} />
        </label>
        <label className={label}>
          <span className={hint}>Chi sei / chi siete</span>
          <textarea className={`${input} min-h-16`} value={profile.about} onChange={(e) => void update({ about: e.target.value })} placeholder="Software house: sviluppo .NET, app Flutter, integrazioni AI per PMI." />
        </label>
        <div className={label}>
          <span className={hint}>Temi di interesse</span>
          <div className="flex flex-wrap gap-1.5">
            {profile.topics.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded bg-violet-100 px-2.5 py-0.5 text-violet-800 dark:bg-violet-900 dark:text-violet-200">
                {t}
                <button aria-label={`Rimuovi ${t}`} onClick={() => void update({ topics: profile.topics.filter((x) => x !== t) })}>
                  <X size={12} />
                </button>
              </span>
            ))}
            <input
              className="min-w-40 rounded border border-dashed border-neutral-300 bg-transparent px-2 py-0.5 outline-none dark:border-neutral-700"
              value={topic}
              placeholder="Aggiungi tema e premi Invio"
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTopic()}
              onBlur={addTopic}
            />
          </div>
        </div>
        <div className="flex gap-3">
          <label className={`${label} flex-1`}>
            <span className={hint}>Obiettivo</span>
            <select className={input} value={profile.goal} onChange={(e) => void update({ goal: e.target.value })}>
              {[...new Set([...GOALS, profile.goal])].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label className={`${label} flex-1`}>
            <span className={hint}>Tono</span>
            <input className={input} value={profile.tone} onChange={(e) => void update({ tone: e.target.value })} />
          </label>
          <label className={`${label} w-36`}>
            <span className={hint}>Lingua</span>
            <select className={input} value={profile.language} onChange={(e) => void update({ language: e.target.value })}>
              {Object.entries(LANGUAGES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={label}>
          <span className={hint}>Da evitare</span>
          <input className={input} value={profile.avoid} onChange={(e) => void update({ avoid: e.target.value })} placeholder="Politica, competitor diretti, post di recruiting" />
        </label>
        <label className={label}>
          <span className={hint}>Esempi di tuoi commenti (uno per riga, opzionale)</span>
          <textarea
            className={`${input} min-h-16`}
            value={profile.examples.join('\n')}
            onChange={(e) => void update({ examples: e.target.value.split('\n') })}
          />
        </label>
        <div className="flex items-center gap-3 text-[13px]">
          <span className={`${hint} w-48`}>Soglia minima relevance</span>
          <input type="range" min={0} max={100} step={1} className="flex-1" value={profile.minRelevance} onChange={(e) => void update({ minRelevance: Number(e.target.value) })} />
          <span className="w-8 text-right font-medium">{profile.minRelevance}</span>
        </div>
        <div className="flex gap-2">
          {settings.activeProfileId !== profile.id && (
            <button className={btn} onClick={() => void saveSettings({ ...settings, activeProfileId: profile.id })}>
              <Check size={13} /> Rendi attivo
            </button>
          )}
          {profiles.length > 1 && (
            <button
              className={btn}
              onClick={() => {
                const rest = profiles.filter((p) => p.id !== profile.id);
                void save(rest).then(() => {
                  setEditingId(rest[0]!.id);
                  if (settings.activeProfileId === profile.id) void saveSettings({ ...settings, activeProfileId: rest[0]!.id });
                });
              }}
            >
              <Trash2 size={13} /> Elimina profilo
            </button>
          )}
        </div>
      </Card>
      <RelationsEditor relations={profile.relations} onChange={(relations) => void update({ relations })} />
    </>
  );
}

const ORIGIN_LABEL: Record<Origin, string> = {
  curated: 'Salvata da te',
  handwritten: 'Scritta da te',
  ai_edited: 'Bozza modificata',
  ai_used: 'Bozza AI',
};

/** Origine da ripristinare quando si toglie la stella a un esempio salvato. */
function unstarredOrigin(a: Interaction): Origin {
  if (!a.aiDraft) return 'handwritten';
  return (a.editRatio ?? 0) < 0.05 ? 'ai_used' : 'ai_edited';
}

function Answers({ profiles }: { profiles: Profile[] }) {
  const [version] = useStorageItem(dbVersionItem);
  const [answers, setAnswers] = useState<Interaction[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'mine' | 'ai'>('all');
  useEffect(() => {
    void listInteractions(undefined, ['comment', 'repost']).then(setAnswers);
  }, [version]);
  if (!answers) return null;
  const mine = (a: Interaction) => a.origin === 'curated' || a.origin === 'handwritten';
  const list = answers.filter((a) => filter === 'all' || (filter === 'mine' ? mine(a) : !mine(a)));
  const profileName = (id: string) => profiles.find((p) => p.id === id)?.name ?? 'Profilo eliminato';

  return (
    <>
      <div className="mt-2">
        <h2 className="text-[14px] font-semibold">Risposte salvate</h2>
        <p className="mt-1 text-[13px] text-neutral-500">
          Le risposte che copi o pubblichi vengono salvate con il loro contesto. Quelle scritte o scelte da te pesano di più: l’AI le usa come esempi di stile, senza copiarle.
        </p>
      </div>
      <div className="flex gap-1.5 text-xs">
        {(
          [
            ['all', `Tutte ${answers.length}`],
            ['mine', `Tue ${answers.filter(mine).length}`],
            ['ai', `Bozze AI ${answers.filter((a) => !mine(a)).length}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`rounded-full border px-3 py-1 ${filter === id ? 'border-green-600 bg-green-600 text-white' : 'border-neutral-400 text-neutral-600 dark:text-neutral-400'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-neutral-500">
          Nessuna risposta ancora. Usa «Copia e apri» nel pannello, pubblica un commento o salva una bozza scritta da te.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {list.map((a) => (
            <Card key={a.id}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">{a.context.author}</span>
                    {a.context.relation !== 'other' && (
                      <span className="rounded bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-300/10 dark:text-sky-300">
                        {RELATIONSHIP_LABELS[a.context.relation]}
                      </span>
                    )}
                    <span>· {a.type === 'repost' ? 'ricondivisione' : 'commento'}</span>
                    <span>· {a.origin ? ORIGIN_LABEL[a.origin] : 'Bozza AI'}</span>
                    {a.usedCount > 1 && <span>· usata {a.usedCount} volte</span>}
                    <span>· peso {interactionWeight(a).toFixed(1)}</span>
                    <span>· {profileName(a.profileId)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{a.context.excerpt}</p>
                  <p className="mt-1.5 text-[13px]">{a.text}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className={btn}
                    title={a.origin === 'curated' ? 'Togli dagli esempi' : 'Usa come esempio'}
                    onClick={() => void putInteraction({ ...a, origin: a.origin === 'curated' ? unstarredOrigin(a) : 'curated', updatedAt: Date.now() })}
                  >
                    <Star size={13} className={a.origin === 'curated' ? 'fill-amber-400 text-amber-500' : ''} />
                  </button>
                  <button className={btn} title="Elimina" onClick={() => void deleteInteraction(a.id)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function NumberField({ text, value, min, max, onChange }: { text: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className={label}>
      <span className={hint}>{text}</span>
      <input className={input} type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))} />
    </label>
  );
}

function AutoscrollSection({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const a = settings.autoscroll;
  const set = (patch: Partial<typeof a>) => save({ ...settings, autoscroll: { ...a, ...patch } });
  return (
    <>
      <Title sub="Lo scroll automatico è opzionale e si ferma da solo ai limiti o quando interagisci con la pagina. LinkedIn vieta l’automazione: usalo con moderazione.">
        Auto-scroll
      </Title>
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <NumberField text="Massimo post per sessione" value={a.maxPosts} min={5} max={200} onChange={(n) => void set({ maxPosts: n })} />
          <NumberField text="Massimo minuti per sessione" value={a.maxMinutes} min={1} max={60} onChange={(n) => void set({ maxMinutes: n })} />
          <NumberField text="Pausa minima tra scroll (s)" value={a.minDelaySec} min={1} max={30} onChange={(n) => void set({ minDelaySec: n, maxDelaySec: Math.max(n, a.maxDelaySec) })} />
          <NumberField text="Pausa massima tra scroll (s)" value={a.maxDelaySec} min={a.minDelaySec} max={60} onChange={(n) => void set({ maxDelaySec: n })} />
        </div>
      </Card>
    </>
  );
}

function Filters({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const f = settings.filters;
  const set = (patch: Partial<typeof f>) => save({ ...settings, filters: { ...f, ...patch } });
  return (
    <>
      <Title sub="Questi post vengono scartati prima dell’analisi, senza consumare token.">Filtri</Title>
      <Card>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={f.skipPromoted} onChange={(e) => void set({ skipPromoted: e.target.checked })} /> Salta i post sponsorizzati
        </label>
        <NumberField text="Lunghezza minima del testo (caratteri)" value={f.minChars} min={0} max={1000} onChange={(n) => void set({ minChars: n })} />
        <label className={label}>
          <span className={hint}>Autori da ignorare (uno per riga)</span>
          <textarea className={`${input} min-h-20`} value={f.blockedAuthors.join('\n')} onChange={(e) => void set({ blockedAuthors: e.target.value.split('\n') })} />
        </label>
      </Card>
    </>
  );
}

function Diagnostics() {
  const [queue] = useStorageItem(queueItem);
  const [inflight] = useStorageItem(inflightItem);
  const [backoff] = useStorageItem(backoffItem);
  const [status] = useStorageItem(statusItem);
  const [log] = useStorageItem(queueLogItem);
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);
  if (!queue || backoff === null || !status || !log) return null;
  const now = Date.now();
  const paused = backoff.until > now;
  const ago = (t: number) => `${Math.max(0, Math.round((now - t) / 1000))} s fa`;
  const KIND: Record<string, string> = { batch: 'Invio', ok: 'OK', retry: 'Ritento', paused: 'Pausa', error: 'Errore', recovered: 'Recupero', unblock: 'Sblocco', fallback: 'Ripiego', index: 'Indice' };
  return (
    <Card>
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-medium">Diagnostica della coda</div>
        <button className={btn} onClick={() => void sendToBackground({ type: 'queue:unblock' })}>
          Sblocca e riprova
        </button>
      </div>
      <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-neutral-500">In coda</dt>
        <dd>{queue.length}</dd>
        <dt className="text-neutral-500">In analisi</dt>
        <dd>{inflight ? `${inflight.urns.length} post, avviato ${ago(inflight.startedAt)}` : 'nessuno'}</dd>
        <dt className="text-neutral-500">Stato</dt>
        <dd className={paused ? 'text-amber-600' : 'text-green-600'}>
          {paused ? (backoff.until > now + 3_600_000 ? 'In pausa finché non sistemi la configurazione' : `In pausa per ${Math.round((backoff.until - now) / 1000)} s`) : 'Attiva'}
        </dd>
        <dt className="text-neutral-500">Ultimo errore</dt>
        <dd className="break-words">{status.lastError ?? '—'}</dd>
      </dl>
      <div>
        <div className="mb-1 text-xs text-neutral-500">Ultimi eventi</div>
        {log.length === 0 ? (
          <p className="text-xs text-neutral-500">Nessun evento.</p>
        ) : (
          <ul className="max-h-56 space-y-0.5 overflow-y-auto font-mono text-[11px]">
            {log.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-16 shrink-0 text-neutral-500">{new Date(e.at).toLocaleTimeString('it-IT')}</span>
                <span className={`w-16 shrink-0 ${e.kind === 'error' || e.kind === 'paused' ? 'text-red-600' : e.kind === 'ok' ? 'text-green-600' : 'text-neutral-600 dark:text-neutral-400'}`}>
                  {KIND[e.kind] ?? e.kind}
                </span>
                <span className="break-words">{e.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Privacy() {
  const [cleared, setCleared] = useState(false);
  const [settings, setSettings] = useStorageItem(settingsItem);
  const [overrides, setOverrides] = useStorageItem(selectorOverridesItem);
  return (
    <>
      <Title>Privacy e dati</Title>
      <Diagnostics />
      {settings && (
        <Card>
          <label className="flex items-start gap-2 text-[13px]">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={settings.pageBadges !== false}
              onChange={(e) => void setSettings({ ...settings, pageBadges: e.target.checked })}
            />
            <span>
              <span className="font-medium">Badge sui post del feed</span>
              <span className="block text-xs text-neutral-500">
                Mostra sulle card lo stato di ogni post (raccolto, in analisi, proposta) con un popover per copiare la bozza. Inserisce piccoli elementi
                nella pagina di LinkedIn: disattivalo se vuoi ridurre al minimo le modifiche alla pagina.
              </span>
            </span>
          </label>
        </Card>
      )}
      <Card>
        <div className="text-[13px] font-medium">Riconoscimento dei post</div>
        {overrides ? (
          <>
            <p className="text-[13px] text-neutral-600 dark:text-neutral-400">
              Stai usando selettori personalizzati, impostati il {new Date(overrides.savedAt).toLocaleString('it-IT')}.
            </p>
            <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1 font-mono text-xs">
              {(['feed', 'card', 'text', 'author'] as const).map((k) => (
                <div key={k} className="contents">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="break-all">{overrides[k] || '(automatico)'}</dd>
                </div>
              ))}
            </dl>
            <div>
              <button className={btn} onClick={() => void setOverrides(null)}>
                Ripristina i selettori predefiniti
              </button>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-neutral-600 dark:text-neutral-400">
            Selettori predefiniti. Se LinkedIn cambia la pagina e i post non vengono più riconosciuti, usa il mirino nel pannello
            laterale per indicare una card e ricalcolarli.
          </p>
        )}
      </Card>
      <Card>
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-neutral-600 dark:text-neutral-400">
          <li>I post letti e i suggerimenti restano in questo browser (IndexedDB).</li>
          <li>Il testo dei post viene inviato solo al provider AI che hai scelto, con la tua chiave.</li>
          <li>Tandem non pubblica, non commenta e non reagisce mai al posto tuo.</li>
          <li>Le API key sono salvate in locale e non vengono sincronizzate tra dispositivi.</li>
        </ul>
        <div>
          <button
            className={btn}
            onClick={async () => {
              await clearAll();
              const s = await statusItem.getValue();
              await statusItem.setValue({ ...s, seen: 0, lastError: null });
              setCleared(true);
            }}
          >
            <Trash2 size={13} /> {cleared ? 'Dati cancellati' : 'Cancella post e suggerimenti'}
          </button>
        </div>
      </Card>
    </>
  );
}
