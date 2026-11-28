import { ArrowDownToLine, Brain, Check, FileText, Filter, Lock, Plug, Plus, Server, Star, TerminalSquare, Trash2, User, X } from 'lucide-react';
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
import { btn, btnPrimary, cx, input, useStorageItem } from '@/lib/ui';
import { ensureNativeMessaging } from '@/lib/ui';
import { MemorySettings } from './MemorySettings';
import { ModelInput, useOllamaModels } from './ModelInput';
import { SessionTimeline } from './SessionTimeline';
import { PersonaEditor } from './PersonaEditor';
import { HOST_INSTALL_CMD } from '@/lib/host';
import { claudeCodeVersion } from '@/lib/providers/claude-code';
import { getLocale, LANGUAGES as UI_LANGUAGES, t } from '@/lib/i18n';

type Section = 'providers' | 'profiles' | 'memory' | 'cv' | 'autoscroll' | 'filters' | 'privacy';
const SECTIONS: { id: Section; icon: typeof Plug }[] = [
  { id: 'providers', icon: Plug },
  { id: 'profiles', icon: User },
  { id: 'memory', icon: Brain },
  { id: 'cv', icon: FileText },
  { id: 'autoscroll', icon: ArrowDownToLine },
  { id: 'filters', icon: Filter },
  { id: 'privacy', icon: Lock },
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

const GOAL_KEYS: Record<string, string> = {
  'lead e visibilità': 'options.goals.leads',
  'employer branding': 'options.goals.employerBranding',
  networking: 'options.goals.networking',
  'thought leadership': 'options.goals.thoughtLeadership',
};
/** I valori salvati restano quelli inviati all'AI; qui si traduce solo come vengono mostrati. */
const goalLabel = (g: string) => (GOAL_KEYS[g] ? t(GOAL_KEYS[g]) : g);

/** Traduzione con segnaposto sostituiti da elementi JSX ({cmd} → <code>…</code>). */
function rich(key: string, nodes: Record<string, React.ReactNode>, params?: Parameters<typeof t>[1]) {
  return t(key, params)
    .split(/(\{\w+\})/)
    .map((part, i) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      return name && name in nodes ? <span key={i}>{nodes[name]}</span> : part;
    });
}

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
        {SECTIONS.map(({ id, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`relative flex items-center gap-2 rounded-md px-3 py-2 text-left transition-colors ${section === id ? 'bg-sky-50 font-semibold text-sky-700 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-sky-600 dark:bg-sky-300/10 dark:text-sky-300' : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'}`}
          >
            <Icon size={15} /> {t(`options.sections.${id}`)}
          </button>
        ))}
      </nav>
      <main className="flex min-w-0 flex-1 flex-col gap-4 pl-6">
        {missingPerms && (
          <div className="flex items-center gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <span className="flex-1">{t('options.perms.message')}</span>
            <button
              className={btn}
              onClick={() => void browser.permissions.request({ origins: REQUIRED_ORIGINS }).then((ok) => setMissingPerms(!ok))}
            >
              {t('options.perms.grant')}
            </button>
          </div>
        )}
        {section === 'providers' && <Providers settings={settings} save={setSettings} />}
        {section === 'profiles' && <Profiles profiles={profiles} save={setProfiles} settings={settings} saveSettings={setSettings} />}
        {section === 'memory' && (
          <>
            <Title sub={t('options.memory.sub')}>{t('options.memory.title')}</Title>
            <MemorySettings settings={settings} save={setSettings} />
            <Answers profiles={profiles} />
          </>
        )}
        {section === 'cv' && <CvSection settings={settings} save={setSettings} />}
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

const PROVIDER_GROUPS: { id: 'cloud' | 'local'; ids: ProviderId[] }[] = [
  { id: 'cloud', ids: ['anthropic', 'openai', 'gemini', 'openrouter'] },
  { id: 'local', ids: ['custom', 'claudeCode'] },
];

/** Monogramma del provider, nei colori del marchio (senza loghi). */
const PROVIDER_MARKS: Record<ProviderId, { text: string; bg: string; fg: string }> = {
  anthropic: { text: 'A', bg: '#d97757', fg: '#fff' },
  openai: { text: 'O', bg: '#0d0d0d', fg: '#fff' },
  gemini: { text: 'G', bg: 'linear-gradient(135deg,#4285f4,#9b72cb 60%,#d96570)', fg: '#fff' },
  openrouter: { text: 'R', bg: '#6467f2', fg: '#fff' },
  custom: { text: '', bg: '#1b1f23', fg: '#fff' },
  claudeCode: { text: '', bg: '#d97757', fg: '#fff' },
};

function ProviderMark({ id }: { id: ProviderId }) {
  const m = PROVIDER_MARKS[id];
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg text-[15px] font-bold" style={{ background: m.bg, color: m.fg }} aria-hidden="true">
      {id === 'custom' ? <Server size={17} /> : id === 'claudeCode' ? <TerminalSquare size={17} /> : m.text}
    </span>
  );
}

function StatusPill({ status }: { status: 'active' | 'configured' | 'none' }) {
  return (
    <span
      className={cx(
        'mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        status === 'active'
          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
          : status === 'configured'
            ? 'bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
            : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
      )}
    >
      <span className={cx('size-1.5 rounded-full', status === 'active' ? 'bg-emerald-600' : status === 'configured' ? 'bg-sky-600' : 'bg-neutral-400')} />
      {t(`options.providers.status.${status}`)}
    </span>
  );
}

/** In alto: quale provider sta lavorando adesso, e con quale modello. */
function ActiveProviderSummary({ settings }: { settings: Settings }) {
  const id = settings.activeProvider;
  const model = settings.providers[id]?.model;
  return (
    <p className="-mt-1 text-[13px] text-neutral-600 dark:text-neutral-400">
      {t('options.providers.inUse', { provider: PROVIDER_LABELS[id] })}
      {model ? <code className="ml-1.5 rounded bg-neutral-100 px-1.5 py-0.5 text-xs dark:bg-neutral-800">{model}</code> : null}
    </p>
  );
}

function Providers({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const [secrets, setSecrets] = useStorageItem(secretsItem);
  const [selected, setSelected] = useState<ProviderId>(settings.activeProvider);
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'error'; msg?: string }>({ state: 'idle' });
  const config = settings.providers[selected];
  // Ollama in locale (porta 11434): la tendina del modello mostra quelli già installati.
  const isOllama = selected === 'custom' && /:11434\b/.test(config.baseUrl ?? '');
  const [localModels, reloadModels] = useOllamaModels(isOllama, config.baseUrl);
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
      if (!(await ensureNativePermission())) throw new Error(t('options.providers.nativeDenied'));
      if (selected === 'custom' && config.baseUrl) {
        // Pattern senza porta: copre qualsiasi porta ed è un sottoinsieme degli optional_host_permissions.
        const u = new URL(config.baseUrl);
        const origin = `${u.protocol}//${u.hostname}/*`;
        const granted = await browser.permissions.request({ origins: [origin] });
        if (!granted) throw new Error(t('options.providers.originDenied', { origin }));
      }
      await createProvider(selected, { ...config, apiKey }).testConnection();
      setTest({ state: 'ok', msg: t('options.providers.connected', { seconds: ((performance.now() - t0) / 1000).toFixed(1) }) });
    } catch (err) {
      setTest({ state: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <>
      <Title sub={t('options.providers.sub')}>{t('options.providers.title')}</Title>
      <ActiveProviderSummary settings={settings} />
      {PROVIDER_GROUPS.map((group) => (
        <section key={group.id} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">{t(`options.providers.group.${group.id}`)}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
            {group.ids.map((id) => {
              const status = settings.activeProvider === id ? 'active' : configured(id) ? 'configured' : 'none';
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected === id}
                  onClick={() => {
                    setSelected(id);
                    setTest({ state: 'idle' });
                  }}
                  className={cx(
                    'group flex items-start gap-3 rounded-lg p-3 text-left transition-[box-shadow,background-color] duration-150',
                    selected === id
                      ? 'bg-sky-50 shadow-[0_0_0_2px_var(--color-sky-600)] dark:bg-sky-950/40 dark:shadow-[0_0_0_2px_var(--color-sky-400)]'
                      : 'bg-white shadow-[0_0_0_1px_rgba(140,140,140,0.25)] hover:shadow-[0_0_0_1px_rgba(140,140,140,0.6)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.1)] dark:hover:shadow-[0_0_0_1px_rgba(255,255,255,0.25)]',
                  )}
                >
                  <ProviderMark id={id} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold">{PROVIDER_LABELS[id]}</span>
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-neutral-500">{t(`options.providers.desc.${id}`)}</span>
                    <StatusPill status={status} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
          <ProviderMark id={selected} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">{PROVIDER_LABELS[selected]}</div>
            <div className="text-xs text-neutral-500">{t(`options.providers.desc.${selected}`)}</div>
          </div>
          {settings.activeProvider === selected ? (
            <StatusPill status="active" />
          ) : (
            <button
              className={btnPrimary}
              onClick={async () => {
                if (!(await ensureNativePermission())) return;
                await save({ ...settings, activeProvider: selected });
                await resetBackoff();
              }}
            >
              <Check size={13} /> {t('options.providers.use')}
            </button>
          )}
        </div>
        {selected === 'custom' && (
          <label className={label}>
            <span className={hint}>{t('options.providers.baseUrl')}</span>
            <input className={input} value={config.baseUrl ?? ''} onChange={(e) => void update({ baseUrl: e.target.value })} placeholder="http://localhost:11434/v1" />
            <span className={`${hint} text-xs`}>
              {t('options.providers.ollamaHint')}
            </span>
          </label>
        )}
        {selected === 'claudeCode' ? (
          <ClaudeCodeSetup />
        ) : (
          <label className={label}>
            <span className={hint}>{selected === 'custom' ? t('options.providers.apiKeyOptional') : t('options.providers.apiKey')}</span>
            <input className={input} type="password" autoComplete="off" value={apiKey} onChange={(e) => void setSecrets({ ...secrets, [selected]: e.target.value.trim() })} />
          </label>
        )}
        <div className="flex gap-3">
          <label className={`${label} flex-1`}>
            <span className={hint}>{t('options.providers.model')}</span>
            <ModelInput
              value={config.model}
              onCommit={(model) => void update({ model })}
              suggestions={PROVIDER_MODELS[selected]}
              local={isOllama ? localModels : undefined}
              onRefresh={isOllama ? reloadModels : undefined}
              kind="chat"
              placeholder={selected === 'claudeCode' ? t('options.providers.modelCli') : t('options.providers.modelId')}
            />
          </label>
          <label className={`${label} w-36`}>
            <span className={hint}>{t('options.providers.batchSize')}</span>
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
            <Plug size={13} /> {test.state === 'running' ? t('options.providers.verifying') : t('options.providers.test')}
          </button>
          {test.msg && <span className={test.state === 'ok' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>{test.msg}</span>}
        </div>
      </Card>
      <ImagesCard settings={settings} save={save} />
    </>
  );
}

/** Immagini dei post al modello: costa token e richiede il permesso per media.licdn.com. */
function ImagesCard({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const images = settings.images ?? { send: false, perPost: 2 };
  const [denied, setDenied] = useState(false);
  const toggle = async (send: boolean) => {
    if (send && !(await browser.permissions.request({ origins: ['https://media.licdn.com/*'] }).catch(() => false))) {
      setDenied(true);
      return;
    }
    setDenied(false);
    await save({ ...settings, images: { ...images, send } });
  };
  return (
    <Card>
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" className="mt-0.5" checked={images.send} onChange={(e) => void toggle(e.target.checked)} />
        <span>
          <span className="font-medium">{t('options.images.label')}</span>
          <span className="block text-xs text-neutral-500">{t('options.images.hint')}</span>
        </span>
      </label>
      {images.send && (
        <NumberField
          text={t('options.images.perPost')}
          value={images.perPost}
          min={1}
          max={4}
          onChange={(n) => void save({ ...settings, images: { ...images, perPost: n } })}
        />
      )}
      {settings.activeProvider === 'claudeCode' && images.send && <p className="text-xs text-amber-700 dark:text-amber-400">{t('options.images.claudeCode')}</p>}
      {denied && <p className="text-xs text-red-700 dark:text-red-400">{t('options.images.denied')}</p>}
    </Card>
  );
}

function ClaudeCodeSetup() {
  const cli = <code>claude</code>;
  const [copied, setCopied] = useState(false);
  const [check, setCheck] = useState<{ state: 'idle' | 'busy' | 'ok' | 'error'; msg?: string }>({ state: 'idle' });
  const verify = async () => {
    setCheck({ state: 'busy' });
    try {
      if (!(await ensureNativeMessaging())) throw new Error(t('options.claudeCode.permissionDenied'));
      const version = await claudeCodeVersion();
      setCheck({ state: 'ok', msg: t('options.claudeCode.connected', { version }) });
    } catch (err) {
      setCheck({ state: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };
  return (
    <div className="flex flex-col gap-2.5 text-[13px]">
      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
        {rich('options.claudeCode.warning', { cli })}
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-neutral-600 dark:text-neutral-400">
        <li>{rich('options.claudeCode.step1', { cli })}</li>
        <li>
          {t('options.claudeCode.step2')}
          <span className="mt-1.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-neutral-100 px-2 py-1.5 font-mono text-xs text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">{HOST_INSTALL_CMD}</code>
            <button
              className={btn}
              onClick={async () => {
                await navigator.clipboard.writeText(HOST_INSTALL_CMD);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check size={13} /> : null} {copied ? t('options.claudeCode.copied') : t('options.claudeCode.copy')}
            </button>
          </span>
        </li>
        <li>{t('options.claudeCode.step3')}</li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => void verify()} disabled={check.state === 'busy'}>
          {check.state === 'busy' ? t('options.claudeCode.checking') : t('options.claudeCode.check')}
        </button>
        {check.msg && (
          <span className={check.state === 'ok' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'} role="status">
            {check.msg}
          </span>
        )}
      </div>
      <p className="text-xs text-neutral-500">{t('options.claudeCode.note')}</p>
    </div>
  );
}

/** Come scrivi: tono per ciascuna relazione e frasi tue (da usare o da evitare). */
function VoiceEditor({ profile, update }: { profile: Profile; update: (patch: Partial<Profile>) => Promise<void> }) {
  const tone = profile.toneByRelation ?? { lead: '', colleague: '', competitor: '', watch: '' };
  const dots: Record<string, string> = { lead: 'bg-sky-600', colleague: 'bg-emerald-600', competitor: 'bg-rose-600', watch: 'bg-violet-600' };
  return (
    <div className="flex flex-col gap-3 rounded-md border border-neutral-200 p-3 dark:border-neutral-800">
      <div>
        <div className="text-[13px] font-medium">{t('options.voice.title')}</div>
        <p className="mt-0.5 text-xs text-neutral-500">{t('options.voice.desc')}</p>
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {(['lead', 'colleague', 'competitor', 'watch'] as const).map((k) => (
          <label key={k} className={label}>
            <span className={`${hint} flex items-center gap-1.5`}>
              <span className={`size-2 rounded-full ${dots[k]}`} /> {t(`options.voice.toward.${k}`)}
            </span>
            <input
              className={input}
              value={tone[k]}
              placeholder={t(`options.voice.ph.${k}`)}
              onChange={(e) => void update({ toneByRelation: { ...tone, [k]: e.target.value } })}
            />
          </label>
        ))}
      </div>
      <div className={label}>
        <span className={hint}>{t('options.voice.use')}</span>
        <ChipInput values={profile.phrasesUse ?? []} onChange={(v) => void update({ phrasesUse: v })} placeholder={t('options.voice.usePh')} tint="bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" />
      </div>
      <div className={label}>
        <span className={hint}>{t('options.voice.avoid')}</span>
        <ChipInput values={profile.phrasesAvoid ?? []} onChange={(v) => void update({ phrasesAvoid: v })} placeholder={t('options.voice.avoidPh')} tint="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300" />
      </div>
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
      {values.map((v) => (
        <span key={v} className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 ${tint}`}>
          {v}
          <button aria-label={t('options.profiles.remove', { name: v })} onClick={() => onChange(values.filter((x) => x !== v))}>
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

/** Persone etichettate dalla toolbar sull'avatar nel feed: si possono togliere da qui. */
function TaggedPeople({ relations, onChange }: { relations: Relations; onChange: (people: Relations['people']) => void }) {
  const people = Object.entries(relations.people ?? {}).sort(([, a], [, b]) => b.at - a.at);
  if (!people.length) return null;
  const tint: Record<string, string> = {
    lead: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    colleague: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    competitor: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    watch: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
    none: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  };
  return (
    <div className={label}>
      <span className={hint}>{t('options.relations.people', { count: people.length })}</span>
      <div className="flex flex-wrap gap-1.5">
        {people.map(([key, p]) => (
          <span key={key} className={cx('inline-flex items-center gap-1.5 rounded-full py-0.5 pr-1 pl-2.5 text-xs font-medium', tint[p.kind])}>
            <a href={`https://www.linkedin.com${key}/`} target="_blank" rel="noreferrer" className="hover:underline">
              {p.name}
            </a>
            <span className="opacity-70">· {p.kind === 'none' ? t('options.relations.peopleNone') : RELATIONSHIP_LABELS[p.kind]}</span>
            <button
              className="grid size-4 place-items-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
              aria-label={t('options.relations.peopleRemove', { name: p.name })}
              onClick={() => {
                const next = { ...relations.people };
                delete next[key];
                onChange(next);
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <span className="text-xs text-neutral-500">{t('options.relations.peopleHelp')}</span>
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
        <div className="text-[13px] font-medium">{t('options.relations.title')}</div>
        <p className="mt-0.5 text-xs text-neutral-500">
          {t('options.relations.desc', {
            colleague: RELATIONSHIP_LABELS.colleague,
            competitor: RELATIONSHIP_LABELS.competitor,
            lead: RELATIONSHIP_LABELS.lead,
            watch: RELATIONSHIP_LABELS.watch,
          })}
        </p>
      </div>
      {field('myCompany', t('options.relations.myCompany'), t('options.relations.myCompanyPh'), green, t('options.relations.myCompanyHelp'))}
      {field('colleagues', t('options.relations.colleagues'), t('options.relations.colleaguesPh'), green)}
      {field('competitors', t('options.relations.competitors'), t('options.relations.companyPh'), rose)}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {field('targetRoles', t('options.relations.leadRoles'), t('options.relations.leadRolesPh'))}
        {field('targetIndustries', t('options.relations.leadIndustries'), t('options.relations.leadIndustriesPh'))}
        {field('targetCompanies', t('options.relations.leadCompanies'), t('options.relations.companyPh'))}
      </div>
      {field('watchlist', t('options.relations.watchlist'), t('options.relations.watchlistPh'), sky, t('options.relations.watchlistHelp'))}
      <TaggedPeople relations={relations} onChange={(people) => set({ people })} />
      <div className="flex flex-col gap-1.5 text-[13px]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={relations.amplifyColleagues} onChange={(e) => set({ amplifyColleagues: e.target.checked })} />
          {t('options.relations.amplify')}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={relations.noRepostCompetitors} onChange={(e) => set({ noRepostCompetitors: e.target.checked })} />
          {t('options.relations.noRepost')}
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
    const v = topic.trim();
    if (v && !profile.topics.includes(v)) void update({ topics: [...profile.topics, v] });
    setTopic('');
  };

  return (
    <>
      <Title sub={t('options.profiles.sub')}>{t('options.profiles.title')}</Title>
      <div className="flex flex-wrap gap-2">
        {profiles.map((p) => (
          <button
            key={p.id}
            onClick={() => setEditingId(p.id)}
            className={`rounded-md px-3 py-1.5 text-[13px] ${p.id === profile.id ? 'border-2 border-sky-500' : 'border border-neutral-200 dark:border-neutral-800'}`}
          >
            {p.name} {settings.activeProfileId === p.id && <span className="text-xs text-green-700 dark:text-green-400">{t('options.profiles.activeTag')}</span>}
          </button>
        ))}
        <button
          className={btn}
          onClick={() => {
            const p = newProfile(t('options.profiles.newName'));
            void save([...profiles, p]).then(() => setEditingId(p.id));
          }}
        >
          <Plus size={13} /> {t('options.profiles.add')}
        </button>
      </div>
      <Card>
        <label className={label}>
          <span className={hint}>{t('options.profiles.name')}</span>
          <input className={input} value={profile.name} onChange={(e) => void update({ name: e.target.value })} />
        </label>
        <label className={label}>
          <span className={hint}>{t('options.profiles.about')}</span>
          <textarea className={`${input} min-h-16`} value={profile.about} onChange={(e) => void update({ about: e.target.value })} placeholder={t('options.profiles.aboutPh')} />
        </label>
        <div className={label}>
          <span className={hint}>{t('options.profiles.topics')}</span>
          <div className="flex flex-wrap gap-1.5">
            {profile.topics.map((v) => (
              <span key={v} className="inline-flex items-center gap-1 rounded bg-violet-100 px-2.5 py-0.5 text-violet-800 dark:bg-violet-900 dark:text-violet-200">
                {v}
                <button aria-label={t('options.profiles.remove', { name: v })} onClick={() => void update({ topics: profile.topics.filter((x) => x !== v) })}>
                  <X size={12} />
                </button>
              </span>
            ))}
            <input
              className="min-w-40 rounded border border-dashed border-neutral-300 bg-transparent px-2 py-0.5 outline-none dark:border-neutral-700"
              value={topic}
              placeholder={t('options.profiles.topicPh')}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTopic()}
              onBlur={addTopic}
            />
          </div>
        </div>
        <div className="flex gap-3">
          <label className={`${label} flex-1`}>
            <span className={hint}>{t('options.profiles.goal')}</span>
            <select className={input} value={profile.goal} onChange={(e) => void update({ goal: e.target.value })}>
              {[...new Set([...GOALS, profile.goal])].map((g) => (
                <option key={g} value={g}>
                  {goalLabel(g)}
                </option>
              ))}
            </select>
          </label>
          <label className={`${label} flex-1`}>
            <span className={hint}>{t('options.profiles.tone')}</span>
            <input className={input} value={profile.tone} onChange={(e) => void update({ tone: e.target.value })} />
          </label>
          <label className={`${label} w-36`}>
            <span className={hint}>{t('options.profiles.language')}</span>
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
          <span className={hint}>{t('options.profiles.avoid')}</span>
          <input className={input} value={profile.avoid} onChange={(e) => void update({ avoid: e.target.value })} placeholder={t('options.profiles.avoidPh')} />
        </label>
        <label className={label}>
          <span className={hint}>{t('options.profiles.examples')}</span>
          <textarea
            className={`${input} min-h-16`}
            value={profile.examples.join('\n')}
            onChange={(e) => void update({ examples: e.target.value.split('\n') })}
          />
        </label>
        <VoiceEditor profile={profile} update={update} />
        <div className="flex items-center gap-3 text-[13px]">
          <span className={`${hint} w-48`}>{t('options.profiles.minRelevance')}</span>
          <input type="range" min={0} max={100} step={1} className="flex-1" value={profile.minRelevance} onChange={(e) => void update({ minRelevance: Number(e.target.value) })} />
          <span className="w-8 text-right font-medium">{profile.minRelevance}</span>
        </div>
        <div className="flex gap-2">
          {settings.activeProfileId !== profile.id && (
            <button className={btn} onClick={() => void saveSettings({ ...settings, activeProfileId: profile.id })}>
              <Check size={13} /> {t('options.profiles.makeActive')}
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
              <Trash2 size={13} /> {t('options.profiles.delete')}
            </button>
          )}
        </div>
      </Card>
      <PersonaEditor profile={profile} update={update} />
      <RelationsEditor relations={profile.relations} onChange={(relations) => void update({ relations })} />
    </>
  );
}

const originLabel = (o: Origin) => t(`options.origin.${o}`);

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
  const profileName = (id: string) => profiles.find((p) => p.id === id)?.name ?? t('options.answers.deletedProfile');

  return (
    <>
      <div className="mt-2">
        <h2 className="text-[14px] font-semibold">{t('options.answers.title')}</h2>
        <p className="mt-1 text-[13px] text-neutral-500">
          {t('options.answers.intro')}
        </p>
      </div>
      <div className="flex gap-1.5 text-xs">
        {(
          [
            ['all', t('options.answers.filterAll', { count: answers.length })],
            ['mine', t('options.answers.filterMine', { count: answers.filter(mine).length })],
            ['ai', t('options.answers.filterAi', { count: answers.filter((a) => !mine(a)).length })],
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
          {t('options.answers.empty')}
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
                    <span>· {a.type === 'repost' ? t('options.answers.repost') : t('options.answers.comment')}</span>
                    <span>· {originLabel(a.origin ?? 'ai_used')}</span>
                    {a.usedCount > 1 && <span>· {t('options.answers.usedCount', { count: a.usedCount })}</span>}
                    <span>· {t('options.answers.weight', { weight: interactionWeight(a).toFixed(1) })}</span>
                    <span>· {profileName(a.profileId)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{a.context.excerpt}</p>
                  <p className="mt-1.5 text-[13px]">{a.text}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className={btn}
                    title={a.origin === 'curated' ? t('options.answers.unstar') : t('options.answers.star')}
                    onClick={() => void putInteraction({ ...a, origin: a.origin === 'curated' ? unstarredOrigin(a) : 'curated', updatedAt: Date.now() })}
                  >
                    <Star size={13} className={a.origin === 'curated' ? 'fill-amber-400 text-amber-500' : ''} />
                  </button>
                  <button className={btn} title={t('options.answers.delete')} onClick={() => void deleteInteraction(a.id)}>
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

/** Esempi di stile pronti: riempiono il prompt, che resta modificabile. */
const CV_PRESETS = ['classic', 'tech', 'executive', 'creative'] as const;

/** Curriculum: lo stile si descrive a parole (prompt), l'AI sceglie impaginazione, font e colore tra quelli previsti. */
function CvSection({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const cv = settings.cv ?? { style: '', language: 'auto' };
  const [style, setStyle] = useState(cv.style);
  const dirty = style !== cv.style;
  const set = (patch: Partial<Settings['cv']>) => void save({ ...settings, cv: { ...cv, ...patch } });
  return (
    <>
      <Title sub={t('options.cv.sub')}>{t('options.cv.title')}</Title>
      <Card>
        <label className={label}>
          <span className="text-[13px] font-medium">{t('options.cv.style')}</span>
          <span className={hint}>{t('options.cv.styleHint')}</span>
          <textarea
            className={`${input} min-h-36 resize-y text-[13px] leading-relaxed`}
            value={style}
            placeholder={t('options.cv.placeholder')}
            onChange={(e) => setStyle(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-neutral-500">{t('options.cv.presets')}</span>
          {CV_PRESETS.map((p) => (
            <button key={p} className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700" onClick={() => setStyle(t(`options.cv.preset.${p}.text`))}>
              {t(`options.cv.preset.${p}.name`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={!dirty} onClick={() => set({ style })}>
            <Check size={13} /> {t('options.cv.save')}
          </button>
          {dirty && (
            <button className={btn} onClick={() => setStyle(cv.style)}>
              {t('options.cv.discard')}
            </button>
          )}
        </div>
      </Card>
      <Card>
        <label className={label}>
          <span className="text-[13px] font-medium">{t('options.cv.language')}</span>
          <select className={`${input} max-w-sm text-[13px]`} value={cv.language} onChange={(e) => set({ language: e.target.value })}>
            <option value="auto">{t('options.cv.languageAuto')}</option>
            {UI_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-neutral-500">{t('options.cv.howto')}</p>
        <div>
          <a className={btn} href={browser.runtime.getURL('/cv.html')} target="_blank" rel="noreferrer">
            <FileText size={13} /> {t('options.cv.open')}
          </a>
        </div>
      </Card>
    </>
  );
}

function AutoscrollSection({ settings, save }: { settings: Settings; save: SaveSettings }) {
  const a = settings.autoscroll;
  const set = (patch: Partial<typeof a>) => save({ ...settings, autoscroll: { ...a, ...patch } });
  return (
    <>
      <Title sub={t('options.autoscroll.sub')}>{t('options.autoscroll.title')}</Title>
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <NumberField text={t('options.autoscroll.maxPosts')} value={a.maxPosts} min={5} max={200} onChange={(n) => void set({ maxPosts: n })} />
          <NumberField text={t('options.autoscroll.maxMinutes')} value={a.maxMinutes} min={1} max={60} onChange={(n) => void set({ maxMinutes: n })} />
          <NumberField text={t('options.autoscroll.minDelay')} value={a.minDelaySec} min={1} max={30} onChange={(n) => void set({ minDelaySec: n, maxDelaySec: Math.max(n, a.maxDelaySec) })} />
          <NumberField text={t('options.autoscroll.maxDelay')} value={a.maxDelaySec} min={a.minDelaySec} max={60} onChange={(n) => void set({ maxDelaySec: n })} />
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
      <Title sub={t('options.filters.sub')}>{t('options.filters.title')}</Title>
      <Card>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={f.skipPromoted} onChange={(e) => void set({ skipPromoted: e.target.checked })} /> {t('options.filters.skipPromoted')}
        </label>
        <NumberField text={t('options.filters.minChars')} value={f.minChars} min={0} max={1000} onChange={(n) => void set({ minChars: n })} />
        <label className={label}>
          <span className={hint}>{t('options.filters.blockedAuthors')}</span>
          <textarea className={`${input} min-h-20`} value={f.blockedAuthors.join('\n')} onChange={(e) => void set({ blockedAuthors: e.target.value.split('\n') })} />
        </label>
      </Card>
      <Card>
        <NumberField
          text={t('options.cleanup.label')}
          value={settings.collectedTtlHours ?? 24}
          min={0}
          max={720}
          onChange={(n) => void save({ ...settings, collectedTtlHours: n })}
        />
        <p className="-mt-1 text-xs text-neutral-500">
          {(settings.collectedTtlHours ?? 24) > 0 ? t('options.cleanup.hint', { count: settings.collectedTtlHours ?? 24 }) : t('options.cleanup.never')}
        </p>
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
  const ago = (at: number) => t('options.diag.ago', { seconds: Math.max(0, Math.round((now - at) / 1000)) });
  const KINDS = ['batch', 'ok', 'retry', 'paused', 'error', 'recovered', 'unblock', 'fallback', 'index'];
  return (
    <Card>
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-medium">{t('options.diag.title')}</div>
        <button className={btn} onClick={() => void sendToBackground({ type: 'queue:unblock' })}>
          {t('options.diag.unblock')}
        </button>
      </div>
      <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-neutral-500">{t('options.diag.queued')}</dt>
        <dd>{queue.length}</dd>
        <dt className="text-neutral-500">{t('options.diag.analyzing')}</dt>
        <dd>{inflight ? t('options.diag.analyzingDetail', { count: inflight.urns.length, ago: ago(inflight.startedAt) }) : t('options.diag.none')}</dd>
        <dt className="text-neutral-500">{t('options.diag.status')}</dt>
        <dd className={paused ? 'text-amber-600' : 'text-green-600'}>
          {paused ? (backoff.until > now + 3_600_000 ? t('options.diag.pausedUntilFixed') : t('options.diag.pausedFor', { seconds: Math.round((backoff.until - now) / 1000) })) : t('options.diag.running')}
        </dd>
        <dt className="text-neutral-500">{t('options.diag.lastError')}</dt>
        <dd className="break-words">{status.lastError ?? '—'}</dd>
      </dl>
      <div>
        <div className="mb-1 text-xs text-neutral-500">{t('options.diag.events')}</div>
        {log.length === 0 ? (
          <p className="text-xs text-neutral-500">{t('options.diag.noEvents')}</p>
        ) : (
          <ul className="max-h-56 space-y-0.5 overflow-y-auto font-mono text-[11px]">
            {log.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-16 shrink-0 text-neutral-500">{new Date(e.at).toLocaleTimeString(getLocale())}</span>
                <span className={`w-16 shrink-0 ${e.kind === 'error' || e.kind === 'paused' ? 'text-red-600' : e.kind === 'ok' ? 'text-green-600' : 'text-neutral-600 dark:text-neutral-400'}`}>
                  {KINDS.includes(e.kind) ? t(`options.diag.kind.${e.kind}`) : e.kind}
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
      <Title>{t('options.privacy.title')}</Title>
      <SessionTimeline />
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
              <span className="font-medium">{t('options.privacy.badges')}</span>
              <span className="block text-xs text-neutral-500">
                {t('options.privacy.badgesHint')}
              </span>
            </span>
          </label>
          <fieldset className="flex flex-col gap-1.5 border-t border-neutral-200 pt-3 text-[13px] dark:border-neutral-800">
            <legend className="sr-only">{t('options.privacy.rail')}</legend>
            <span className="font-medium" aria-hidden="true">{t('options.privacy.rail')}</span>
            <span className="-mt-1 mb-1 text-xs text-neutral-500">{t('options.privacy.railHint')}</span>
            {(['show', 'panel', 'hide'] as const).map((mode) => (
              <label key={mode} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="rightRail"
                  checked={(settings.rightRail ?? 'show') === mode}
                  onChange={() => void setSettings({ ...settings, rightRail: mode })}
                />
                {t(`options.privacy.railMode.${mode}`)}
              </label>
            ))}
          </fieldset>
        </Card>
      )}
      <Card>
        <div className="text-[13px] font-medium">{t('options.privacy.detection')}</div>
        {overrides ? (
          <>
            <p className="text-[13px] text-neutral-600 dark:text-neutral-400">
              {t('options.privacy.customSelectors', { date: new Date(overrides.savedAt).toLocaleString(getLocale()) })}
            </p>
            <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1 font-mono text-xs">
              {(['feed', 'card', 'text', 'author'] as const).map((k) => (
                <div key={k} className="contents">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="break-all">{overrides[k] || t('options.privacy.auto')}</dd>
                </div>
              ))}
            </dl>
            <div>
              <button className={btn} onClick={() => void setOverrides(null)}>
                {t('options.privacy.reset')}
              </button>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-neutral-600 dark:text-neutral-400">
            {t('options.privacy.defaultSelectors')}
          </p>
        )}
      </Card>
      <Card>
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-neutral-600 dark:text-neutral-400">
          <li>{t('options.privacy.point1')}</li>
          <li>{t('options.privacy.point2')}</li>
          <li>{t('options.privacy.point3')}</li>
          <li>{t('options.privacy.point4')}</li>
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
            <Trash2 size={13} /> {cleared ? t('options.privacy.cleared') : t('options.privacy.clear')}
          </button>
        </div>
      </Card>
    </>
  );
}
