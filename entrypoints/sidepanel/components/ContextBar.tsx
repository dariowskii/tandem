import { Bot, ChevronDown, UserRound } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { Profile } from '@/lib/profiles';
import { PROVIDER_LABELS, PROVIDER_MODELS, type ProviderId, type Settings } from '@/lib/settings';
import { cx } from '@/lib/ui';

/** Select nativa vestita da chip: accessibile da tastiera e senza popover custom. */
function ChipSelect({
  icon,
  label,
  value,
  onChange,
  children,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cx(
        'relative flex min-w-0 items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 py-1 pr-6 pl-2 text-xs hover:border-neutral-300 focus-within:border-sky-500 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700',
        className,
      )}
      title={label}
    >
      <span className="shrink-0 text-neutral-500">{icon}</span>
      <select
        aria-label={label}
        className="min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-1.5 text-neutral-400" />
    </label>
  );
}

/** Etichetta corta del modello: "claude-opus-5-5" → "Opus 5.5". */
function shortModel(model: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?$/.exec(model);
  if (m) return `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
  return model ? model.charAt(0).toUpperCase() + model.slice(1) : t('panel.context.defaultShort');
}

export function ContextBar({
  settings,
  profiles,
  onProfile,
  onModelChoice,
}: {
  settings: Settings;
  profiles: Profile[];
  onProfile: (id: string) => void;
  /** Scelta combinata provider + modello. */
  onModelChoice: (provider: ProviderId, model: string) => void;
}) {
  const active = settings.activeProvider;
  const activeModel = settings.providers[active]?.model ?? '';

  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1.5">
      <ChipSelect icon={<UserRound size={13} />} label={t('panel.context.profile')} value={settings.activeProfileId} onChange={onProfile}>
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </ChipSelect>
      <ChipSelect
        icon={<Bot size={13} />}
        label={`${PROVIDER_LABELS[active]} · ${activeModel || t('panel.context.defaultModel')}`}
        value={`${active}|${activeModel}`}
        onChange={(v) => {
          const [provider, ...rest] = v.split('|');
          onModelChoice(provider as ProviderId, rest.join('|'));
        }}
      >
        {(Object.keys(PROVIDER_LABELS) as ProviderId[]).map((id) => {
          const current = settings.providers[id]?.model ?? '';
          const models = [...new Set([current, ...PROVIDER_MODELS[id]])].filter((m, i, all) => m || all.length === 1);
          return (
            <optgroup key={id} label={PROVIDER_LABELS[id]}>
              {(models.length ? models : ['']).map((m) => (
                <option key={m} value={`${id}|${m}`}>
                  {id === 'claudeCode' ? 'Claude Code' : PROVIDER_LABELS[id]} · {m ? shortModel(m) : t('panel.context.toConfigure')}
                </option>
              ))}
            </optgroup>
          );
        })}
      </ChipSelect>
    </div>
  );
}
