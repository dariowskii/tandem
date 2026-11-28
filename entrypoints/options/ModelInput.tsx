import { Check, Download, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import type { OllamaModel } from '@/lib/ollama';
import { cx, input } from '@/lib/ui';

/** Attesa dopo l'ultima lettera prima di salvare il nome del modello (niente download o indici a ogni tasto). */
export const MODEL_DEBOUNCE_MS = 750;

type LocalModels = { state: 'idle' | 'loading' } | { state: 'ok'; models: OllamaModel[] } | { state: 'error'; error: string };

/** Modelli installati nell'Ollama locale (chiesti al background, dove localhost risponde senza OLLAMA_ORIGINS). */
export function useOllamaModels(enabled: boolean, baseUrl?: string): [LocalModels, () => void] {
  const [state, setState] = useState<LocalModels>({ state: 'idle' });
  const load = useCallback(() => {
    if (!enabled) return;
    setState({ state: 'loading' });
    void sendToBackground({ type: 'ollama:models', baseUrl })
      .then((res) => {
        const r = res as { ok: boolean; models?: OllamaModel[]; error?: string } | undefined;
        setState(r?.ok ? { state: 'ok', models: r.models ?? [] } : { state: 'error', error: r?.error ?? '' });
      })
      .catch((err: unknown) => setState({ state: 'error', error: err instanceof Error ? err.message : String(err) }));
  }, [enabled, baseUrl]);
  useEffect(load, [load]);
  return [state, load];
}

const gb = (bytes: number) => (bytes ? `${new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(bytes / 1e9)} GB` : '');

/**
 * Campo del modello: si scrive liberamente o si sceglie dalla tendina, che
 * mostra prima i modelli installati in Ollama (con dimensione) e poi quelli
 * suggeriti. Il valore si salva 0,75 s dopo l'ultima lettera.
 */
export function ModelInput({
  value,
  onCommit,
  suggestions,
  local,
  kind,
  placeholder,
  onRefresh,
  className,
}: {
  value: string;
  onCommit: (v: string) => void;
  suggestions: string[];
  /** Modelli dell'Ollama locale, se il provider è Ollama. */
  local?: LocalModels;
  /** Quali modelli locali proporre per primi. */
  kind?: 'chat' | 'embedding';
  placeholder?: string;
  onRefresh?: () => void;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const timer = useRef<number | undefined>(undefined);
  const committed = useRef(value);

  // Valore cambiato altrove (altro profilo, ripristino): si allinea se non si sta scrivendo.
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setDraft(value);
    }
  }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const commit = (v: string) => {
    window.clearTimeout(timer.current);
    const clean = v.trim();
    if (clean === committed.current) return;
    committed.current = clean;
    onCommit(clean);
  };
  const change = (v: string) => {
    setDraft(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(v), MODEL_DEBOUNCE_MS);
  };

  const models = local?.state === 'ok' ? local.models : [];
  const preferred = models.filter((m) => (kind === 'embedding' ? m.embedding : !m.embedding));
  const others = models.filter((m) => !preferred.includes(m));
  const installed = new Set(models.map((m) => m.name));
  const missing = local?.state === 'ok' && draft.trim() && !installed.has(draft.trim()) && !installed.has(draft.trim().replace(/:latest$/, ''));

  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <div className="flex gap-1.5">
        <input
          className={cx(input, 'flex-1')}
          list={id}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(draft);
          }}
          spellCheck={false}
          autoComplete="off"
        />
        {onRefresh && (
          <button
            type="button"
            className="grid size-9 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
            onClick={onRefresh}
            aria-label={t('options.models.refresh')}
            title={t('options.models.refresh')}
          >
            {local?.state === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        )}
      </div>
      <datalist id={id}>
        {[...preferred, ...others].map((m) => (
          <option key={`l-${m.name}`} value={m.name} label={[t('options.models.installed'), gb(m.size), m.parameterSize].filter(Boolean).join(' · ')} />
        ))}
        {suggestions
          .filter((s) => !installed.has(s))
          .map((s) => (
            <option key={`s-${s}`} value={s} label={local?.state === 'ok' ? t('options.models.notInstalled') : undefined} />
          ))}
      </datalist>
      {local && local.state !== 'idle' && (
        <span className="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
          {local.state === 'loading' && t('options.models.loading')}
          {local.state === 'error' && t('options.models.unreachable')}
          {local.state === 'ok' &&
            (preferred.length ? (
              <>
                <Check size={12} className="text-emerald-600" /> {t('options.models.found', { count: preferred.length })}{' '}
                {preferred.slice(0, 6).map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => {
                      setDraft(m.name);
                      commit(m.name);
                    }}
                    className={cx(
                      'rounded-full px-2 py-0.5 font-medium',
                      m.name === draft.trim() ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300',
                    )}
                  >
                    {m.name}
                  </button>
                ))}
              </>
            ) : (
              t(kind === 'embedding' ? 'options.models.noneEmbedding' : 'options.models.noneChat')
            ))}
        </span>
      )}
      {missing && (
        <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
          <Download size={12} /> {t('options.models.missing')} <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">ollama pull {draft.trim()}</code>
        </span>
      )}
    </div>
  );
}
