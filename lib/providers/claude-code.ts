import { ANALYSIS_JSON_SCHEMA, parseAnalysis } from '../schema';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { ConfigError, RetryableError, type ProviderFactory } from './types';

export const NATIVE_HOST = 'dev.interactor.claude_host';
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
 * Parla col native messaging host (`npm run install-host`), che esegue
 * `claude -p` senza tool in una cartella temporanea. Una porta per richiesta:
 * il processo dell'host termina quando la porta si chiude.
 */
function callHost(message: Record<string, unknown>, signal?: AbortSignal): Promise<HostReply> {
  return new Promise((resolve, reject) => {
    let port: ReturnType<typeof browser.runtime.connectNative>;
    if (typeof browser.runtime.connectNative !== 'function') {
      reject(new ConfigError('Native messaging non disponibile: ricarica Interactor da chrome://extensions'));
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
    const timer = setTimeout(() => finish(() => reject(new RetryableError('La CLI claude non ha risposto in tempo'))), TIMEOUT_MS);
    const onAbort = () => finish(() => reject(new DOMException('Annullato', 'AbortError')));
    signal?.addEventListener('abort', onAbort);

    port.onMessage.addListener((raw) => {
      const reply = raw as HostReply;
      if (reply.id === id || reply.id === null) finish(() => resolve(reply));
    });
    port.onDisconnect.addListener(() => {
      const reason = browser.runtime.lastError?.message ?? (port as { error?: { message?: string } }).error?.message ?? 'Host chiuso';
      finish(() => reject(mapHostError(reason)));
    });
    port.postMessage({ ...message, id });
  });
}

function mapHostError(message: string): Error {
  if (/not found|not exist|non trovato|no such native/i.test(message)) {
    return new ConfigError('Host di Claude Code non installato: esegui `npm run install-host` e riavvia il browser');
  }
  if (/has exited|failed to start/i.test(message)) {
    return new ConfigError(
      'L’host di Claude Code si è chiuso subito. Riesegui `npm run install-host`, riavvia il browser e, se continua, guarda il log in ~/Library/Application Support/Interactor/native-host/host.log',
    );
  }
  if (/forbidden|not allowed|access.*denied/i.test(message)) {
    return new ConfigError('Host di Claude Code non autorizzato per questa estensione: riesegui `npm run install-host`');
  }
  return new RetryableError(`Host di Claude Code: ${message}`);
}

/** Errori della CLI: login scaduto e limiti d'uso richiedono un intervento o un'attesa. */
function mapCliError(message: string): Error {
  if (/authenticat|oauth|log ?in|not logged/i.test(message)) {
    return new ConfigError(`La CLI claude non è autenticata: esegui \`claude\` nel terminale e fai il login (${message})`);
  }
  if (/usage limit|rate limit|limit reached|overloaded|529|429/i.test(message)) {
    return new RetryableError(`Limite d'uso di Claude raggiunto: ${message}`, 10 * 60_000);
  }
  return new Error(`CLI claude: ${message}`);
}

export const createClaudeCodeProvider: ProviderFactory = (config) => {
  const model = config.model || '';

  async function ensurePermission() {
    const granted = await browser.permissions.contains({ permissions: ['nativeMessaging'] });
    if (!granted) throw new ConfigError('Concedi il permesso "native messaging" dalle impostazioni di Interactor');
  }

  return {
    async analyze(posts, profile, signal) {
      await ensurePermission();
      const { text, idToUrn } = buildUserPrompt(posts, profile);
      const reply = await callHost(
        {
          type: 'analyze',
          system: buildSystemPrompt(profile),
          prompt: text,
          schema: ANALYSIS_JSON_SCHEMA,
          model,
          effort: 'low',
        },
        signal,
      );
      if (!reply.ok) throw mapCliError(reply.error ?? 'errore sconosciuto');
      const suggestions = parseAnalysis(reply.data, new Set(idToUrn.keys())).map((s) => ({
        ...s,
        postId: idToUrn.get(s.postId)!,
      }));
      return { suggestions, model: reply.model ?? `claude-code:${model || 'default'}` };
    },

    async testConnection() {
      await ensurePermission();
      const reply = await callHost({ type: 'ping' });
      if (!reply.ok) throw mapCliError(reply.error ?? 'errore sconosciuto');
    },
  };
};

/** Versione della CLI vista dall'host (per le impostazioni). */
export async function claudeCodeVersion(): Promise<string> {
  const reply = await callHost({ type: 'ping' });
  if (!reply.ok) throw mapCliError(reply.error ?? 'errore sconosciuto');
  return reply.version ?? '';
}
