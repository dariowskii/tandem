import { analyzeViaJson } from './analyze';
import { ConfigError, RetryableError, type AiProvider, type ProviderFactory } from './types';
import { t } from '@/lib/i18n';
import { HOST_INSTALL_CMD } from '@/lib/host';

export const NATIVE_HOST = 'dev.tandem.claude_host';
/** Una chiamata alla CLI avvia un processo e può pensare a lungo. */
const TIMEOUT_MS = 5 * 60_000;

interface HostReply {
  id: string;
  ok: boolean;
  data?: unknown;
  model?: string | null;
  version?: string;
  error?: string;
}

/**
 * Parla col native messaging host (`npx tandem-host install`), che esegue
 * `claude -p` senza tool in una cartella temporanea. Una porta per richiesta:
 * il processo dell'host termina quando la porta si chiude.
 */
function callHost(message: Record<string, unknown>, signal?: AbortSignal): Promise<HostReply> {
  return new Promise((resolve, reject) => {
    let port: ReturnType<typeof browser.runtime.connectNative>;
    if (typeof browser.runtime.connectNative !== 'function') {
      reject(new ConfigError(t('errors.claudeCode.nativeUnavailable')));
      return;
    }
    try {
      port = browser.runtime.connectNative(NATIVE_HOST);
    } catch (err) {
      reject(mapHostError(err instanceof Error ? err.message : String(err)));
      return;
    }
    const id = crypto.randomUUID();
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      try {
        port.disconnect();
      } catch {
        /* già chiusa */
      }
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new RetryableError(t('errors.claudeCode.timeout')))), TIMEOUT_MS);
    const onAbort = () => finish(() => reject(new DOMException(t('errors.cancelled'), 'AbortError')));
    signal?.addEventListener('abort', onAbort);

    port.onMessage.addListener((raw) => {
      const reply = raw as HostReply;
      if (reply.id === id || reply.id === null) finish(() => resolve(reply));
    });
    port.onDisconnect.addListener(() => {
      const reason = browser.runtime.lastError?.message ?? (port as { error?: { message?: string } }).error?.message ?? t('errors.claudeCode.hostClosedDefault');
      finish(() => reject(mapHostError(reason)));
    });
    port.postMessage({ ...message, id });
  });
}

function mapHostError(message: string): Error {
  if (/not found|not exist|non trovato|no such native/i.test(message)) {
    return new ConfigError(t('errors.claudeCode.hostNotInstalled', { command: HOST_INSTALL_CMD }));
  }
  if (/has exited|failed to start/i.test(message)) {
    return new ConfigError(
      t('errors.claudeCode.hostExited', { command: HOST_INSTALL_CMD, logPath: '~/Library/Application Support/Tandem/native-host/host.log' }),
    );
  }
  if (/forbidden|not allowed|access.*denied/i.test(message)) {
    return new ConfigError(t('errors.claudeCode.hostForbidden', { command: HOST_INSTALL_CMD }));
  }
  return new RetryableError(t('errors.claudeCode.host', { message }));
}

/** Errori della CLI: login scaduto e limiti d'uso richiedono un intervento o un'attesa. */
function mapCliError(message: string): Error {
  if (/authenticat|oauth|log ?in|not logged/i.test(message)) {
    return new ConfigError(t('errors.claudeCode.notAuthenticated', { command: 'claude', message }));
  }
  if (/usage limit|rate limit|limit reached|overloaded|529|429/i.test(message)) {
    return new RetryableError(t('errors.claudeCode.usageLimit', { message }), 10 * 60_000);
  }
  return new Error(t('errors.claudeCode.cli', { message }));
}

export const createClaudeCodeProvider: ProviderFactory = (config) => {
  const model = config.model || '';

  async function ensurePermission() {
    const granted = await browser.permissions.contains({ permissions: ['nativeMessaging'] });
    if (!granted) throw new ConfigError(t('errors.claudeCode.permission'));
  }

  const provider: AiProvider = {
    analyze: (posts, profile, signal) => analyzeViaJson(provider, posts, profile, signal),

    async generateJson(req, signal) {
      await ensurePermission();
      const reply = await callHost({ type: 'analyze', system: req.system, prompt: req.user, schema: req.schema, model, effort: 'low' }, signal);
      if (!reply.ok) throw mapCliError(reply.error ?? t('errors.claudeCode.unknownError'));
      return { data: reply.data, model: reply.model ?? `claude-code:${model || 'default'}` };
    },

    async testConnection() {
      await ensurePermission();
      const reply = await callHost({ type: 'ping' });
      if (!reply.ok) throw mapCliError(reply.error ?? t('errors.claudeCode.unknownError'));
    },
  };
  return provider;
};

/** Versione della CLI vista dall'host (per le impostazioni). */
export async function claudeCodeVersion(): Promise<string> {
  const reply = await callHost({ type: 'ping' });
  if (!reply.ok) throw mapCliError(reply.error ?? t('errors.claudeCode.unknownError'));
  return reply.version ?? '';
}
