import { HOST_INSTALL_CMD } from '@/lib/host';
import { Check, ExternalLink, KeyRound, Terminal, UserRound } from 'lucide-react';
import { Fragment, useState } from 'react';
import { t } from '@/lib/i18n';
import { KEYLESS_PROVIDERS, PROVIDER_LABELS, secretsItem, settingsItem, type ProviderId, type Settings } from '@/lib/settings';
import { btn, btnPrimary, cx, input, openOptions } from '@/lib/ui';
import { ensureNativeMessaging } from '@/lib/ui';

function StepRow({
  n,
  done,
  title,
  children,
}: {
  n: number;
  done: boolean;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-2.5">
      <span
        className={cx(
          'mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium',
          done ? 'bg-green-600 text-white' : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
        )}
      >
        {done ? <Check size={12} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx('text-[13px] font-medium', done && 'text-neutral-500 line-through decoration-neutral-400')}>{title}</p>
        {!done && children && <div className="mt-1.5">{children}</div>}
      </div>
    </li>
  );
}

/** Checklist iniziale: provider, profilo, feed. Sparisce quando è tutto pronto. */
export function Setup({
  settings,
  providerReady,
  profileReady,
  onFeed,
}: {
  settings: Settings;
  providerReady: boolean;
  profileReady: boolean;
  onFeed: boolean;
}) {
  const [key, setKey] = useState('');
  const [mode, setMode] = useState<'key' | 'cli'>('key');
  const [error, setError] = useState<string | null>(null);

  // La chiave va al provider attivo se ne usa una, altrimenti ad Anthropic.
  const keyProvider: ProviderId = KEYLESS_PROVIDERS.includes(settings.activeProvider) ? 'anthropic' : settings.activeProvider;

  const saveKey = async () => {
    const k = key.trim();
    if (keyProvider === 'anthropic' && !/^sk-ant-/.test(k)) {
      setError(t('panel.setup.errAnthropicKey'));
      return;
    }
    if (k.length < 10) {
      setError(t('panel.setup.errKeyShort'));
      return;
    }
    const secrets = await secretsItem.getValue();
    await secretsItem.setValue({ ...secrets, [keyProvider]: k });
    await settingsItem.setValue({ ...settings, activeProvider: keyProvider });
    setKey('');
    setError(null);
  };

  const useClaudeCode = async () => {
    const granted = await ensureNativeMessaging();
    if (!granted) {
      setError(t('panel.setup.errNativeMessaging'));
      return;
    }
    await settingsItem.setValue({ ...settings, activeProvider: 'claudeCode' });
    setError(null);
  };

  return (
    <section className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-900 dark:bg-sky-950/40">
      <p className="mb-2.5 text-xs font-medium tracking-wide text-sky-800 uppercase dark:text-sky-300">{t('panel.setup.title')}</p>
      <ol className="flex flex-col gap-3">
        <StepRow n={1} done={providerReady} title={t('panel.setup.step1')}>
          <div className="mb-2 grid grid-cols-2 gap-1 rounded-md bg-neutral-200/60 p-0.5 text-xs dark:bg-neutral-800">
            {(
              [
                ['key', t('panel.setup.apiKey', { provider: PROVIDER_LABELS[keyProvider] }), <KeyRound key="k" size={12} />],
                ['cli', 'Claude Code', <Terminal key="t" size={12} />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={cx(
                  'flex items-center justify-center gap-1 rounded py-1',
                  mode === id ? 'bg-white font-medium shadow-sm dark:bg-neutral-900' : 'text-neutral-600 dark:text-neutral-400',
                )}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
          {mode === 'key' ? (
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void saveKey();
              }}
            >
              <input
                className={cx(input, 'text-xs')}
                type="password"
                autoComplete="off"
                placeholder={keyProvider === 'anthropic' ? 'sk-ant-…' : t('panel.setup.keyPlaceholder', { provider: PROVIDER_LABELS[keyProvider] })}
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <button className={btnPrimary} type="submit">
                {t('panel.setup.save')}
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-1.5 text-xs text-neutral-600 dark:text-neutral-400">
              <p>
                {t('panel.setup.cliBody', { claude: '{claude}', cmd: '{cmd}' })
                  .split(/(\{claude\}|\{cmd\})/)
                  .map((part, i) =>
                    part === '{claude}' ? (
                      <code key={i}>claude</code>
                    ) : part === '{cmd}' ? (
                      <code key={i} className="rounded bg-neutral-200 px-1 dark:bg-neutral-800">
                        {HOST_INSTALL_CMD}
                      </code>
                    ) : (
                      <Fragment key={i}>{part}</Fragment>
                    ),
                  )}
              </p>
              <button className={cx(btnPrimary, 'self-start')} onClick={() => void useClaudeCode()}>
                {t('panel.setup.useClaudeCode')}
              </button>
            </div>
          )}
          {error && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{error}</p>}
          <button className="mt-1.5 text-xs text-neutral-500 underline-offset-2 hover:underline" onClick={() => openOptions('providers')}>
            {t('panel.setup.otherProviders')}
          </button>
        </StepRow>
        <StepRow n={2} done={profileReady} title={t('panel.setup.step2')}>
          <button className={btn} onClick={() => openOptions('profiles')}>
            <UserRound size={12} /> {t('panel.setup.completeProfile')}
          </button>
        </StepRow>
        <StepRow n={3} done={onFeed} title={t('panel.setup.step3')}>
          <button className={btn} onClick={() => void browser.tabs.update({ url: 'https://www.linkedin.com/feed/' })}>
            <ExternalLink size={12} /> {t('panel.setup.openLinkedinFeed')}
          </button>
        </StepRow>
      </ol>
    </section>
  );
}
