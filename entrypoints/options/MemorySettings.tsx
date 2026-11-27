import { AlertTriangle, Check, Cpu, Loader2, RefreshCw, Server, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clearMemory } from '@/lib/db';
import { preferenceItem } from '@/lib/memory/preference';
import { exampleCandidates } from '@/lib/memory/rag';
import { listInteractions } from '@/lib/memory/store';
import { clearEmbeddings, indexStatus } from '@/lib/memory/vector';
import { sendToBackground } from '@/lib/messaging';
import { dbVersionItem, DEFAULT_MEMORY, embedderStatusItem, type EmbedBackend, type MemorySettings as Memory, type Settings } from '@/lib/settings';
import { btn, btnPrimary, cx, input, useStorageItem } from '@/lib/ui';

const HF_ORIGINS = ['https://huggingface.co/*', 'https://*.hf.co/*'];
const LOCAL_ORIGINS = ['http://localhost/*', 'http://127.0.0.1/*'];

// Dimensioni del file ONNX quantizzato (q8) su Hugging Face, verificate il 27/11/2026.
const TRANSFORMERS_MODELS = [
  { id: 'Xenova/multilingual-e5-small', size: '118 MB', note: 'multilingue, 118 MB (predefinito)' },
  { id: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', size: '118 MB', note: 'multilingue, 118 MB' },
  { id: 'Xenova/all-MiniLM-L6-v2', size: '23 MB', note: 'solo inglese, 23 MB' },
];
const OLLAMA_MODELS = ['nomic-embed-text', 'bge-m3', 'embeddinggemma'];

const mb = (n?: number) => (n ? `${Math.round(n / 1_000_000)} MB` : '');

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      {children}
    </div>
  );
}

function Toggle({ checked, onChange, label, children }: { checked: boolean; onChange: (v: boolean) => void; label: string; children?: React.ReactNode }) {
  return (
    <label className="flex items-start gap-3 text-[13px]">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-green-600' : 'bg-neutral-400 dark:bg-neutral-600')}
      >
        <span className={cx('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', checked && 'translate-x-4')} />
      </button>
      <span>
        <span className="font-medium">{label}</span>
        {children && <span className="block text-xs text-neutral-500">{children}</span>}
      </span>
    </label>
  );
}

/** Impostazioni della memoria personale: esempi per post, ricerca semantica, sintesi del profilo. */
export function MemorySettings({ settings, save }: { settings: Settings; save: (s: Settings) => Promise<void> }) {
  const memory: Memory = { ...DEFAULT_MEMORY, ...settings.memory };
  const [status] = useStorageItem(embedderStatusItem);
  const [version] = useStorageItem(dbVersionItem);
  const [index, setIndex] = useState<{ indexed: number; total: number } | null>(null);
  const [confirmRag, setConfirmRag] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const modelId = memory.backend === 'ollama' ? `ollama:${memory.ollamaModel}` : `transformers:${memory.transformersModel}`;
  const setMemory = (patch: Partial<Memory>) => save({ ...settings, memory: { ...memory, ...patch } });

  useEffect(() => {
    void listInteractions(settings.activeProfileId).then((list) => indexStatus(exampleCandidates(list), modelId)).then(setIndex);
  }, [version, modelId, settings.activeProfileId, status?.state, status?.indexed]);

  const enableRag = async () => {
    const origins = memory.backend === 'ollama' ? LOCAL_ORIGINS : HF_ORIGINS;
    const granted = await browser.permissions.request({ origins }).catch(() => false);
    if (!granted) {
      setNotice(memory.backend === 'ollama' ? 'Serve il permesso per contattare Ollama su localhost.' : 'Serve il permesso per scaricare il modello da Hugging Face.');
      return;
    }
    setConfirmRag(false);
    setNotice(null);
    await setMemory({ rag: true });
    void sendToBackground({ type: 'memory:reindex' });
  };

  const changeBackend = async (backend: EmbedBackend) => {
    if (backend === memory.backend) return;
    if (memory.rag) {
      const ok = await browser.permissions.request({ origins: backend === 'ollama' ? LOCAL_ORIGINS : HF_ORIGINS }).catch(() => false);
      if (!ok) return;
    }
    await setMemory({ backend });
  };

  const rebuild = async () => {
    await clearEmbeddings();
    void sendToBackground({ type: 'memory:reindex' });
    setNotice('Indice svuotato: lo ricalcolo in background.');
  };

  const deleteModel = async () => {
    // transformers.js tiene i pesi in Cache Storage, nell'origine dell'estensione.
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.includes('transformers')).map((k) => caches.delete(k)));
    await clearEmbeddings();
    await setMemory({ rag: false });
    await embedderStatusItem.setValue({ state: 'idle', at: Date.now() });
    setNotice('Modello e indice eliminati. La ricerca semantica è spenta.');
  };

  const pct = index && index.total ? Math.round((index.indexed / index.total) * 100) : 0;
  const loading = status?.state === 'loading' && status.model === memory.transformersModel;

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13px]">
            <span className="font-medium">Esempi per post</span>
            <span className="block text-xs text-neutral-500">Quante risposte passate simili mostrare all’AI per ogni post. 0 le disattiva.</span>
          </span>
          <input
            className={cx(input, 'w-20 text-center')}
            type="number"
            min={0}
            max={5}
            value={settings.examplesPerPost}
            onChange={(e) => void save({ ...settings, examplesPerPost: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })}
          />
        </div>
        <Toggle checked={memory.autoSynthesis} onChange={(v) => void setMemory({ autoSynthesis: v })} label="Aggiorna da solo il profilo «Tu»">
          Una richiesta al tuo provider al massimo una volta al giorno, quando ci sono almeno 10 interazioni nuove. Altrimenti si aggiorna solo con il pulsante.
        </Toggle>
      </Card>

      <Card>
        <Toggle
          checked={memory.rag}
          onChange={(v) => (v ? setConfirmRag(true) : void setMemory({ rag: false }))}
          label="Ricerca semantica (RAG locale)"
        >
          Trova gli esempi per significato e non solo per parole in comune. Gira tutto sul tuo computer; se non è disponibile si torna alla ricerca per parole.
        </Toggle>

        {confirmRag && !memory.rag && (
          <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-[13px] text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
            {memory.backend === 'transformers' ? (
              <p>
                Al primo utilizzo scarico il modello <strong>{memory.transformersModel}</strong> da Hugging Face ({TRANSFORMERS_MODELS.find((m) => m.id === memory.transformersModel)?.size ?? 'qualche decina di MB'}, una volta sola). Poi
                funziona anche offline.
              </p>
            ) : (
              <p>
                Uso Ollama sul tuo computer con il modello <strong>{memory.ollamaModel}</strong>. Scaricalo prima con <code>ollama pull {memory.ollamaModel}</code>.
              </p>
            )}
            <div className="mt-2 flex gap-2">
              <button className={btnPrimary} onClick={() => void enableRag()}>
                Attiva
              </button>
              <button className={btn} onClick={() => setConfirmRag(false)}>
                Annulla
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Dove calcolare gli embedding">
          {(
            [
              ['transformers', Cpu, 'Nel browser', 'transformers.js, nessun programma da installare'],
              ['ollama', Server, 'Ollama', 'usa il base URL del provider locale'],
            ] as const
          ).map(([id, Icon, title, sub]) => (
            <button
              key={id}
              role="radio"
              aria-checked={memory.backend === id}
              onClick={() => void changeBackend(id)}
              className={cx(
                'flex items-start gap-2 rounded-lg border p-3 text-left text-[13px] transition-colors',
                memory.backend === id
                  ? 'border-sky-600 bg-sky-50 shadow-[inset_0_0_0_1px_var(--color-sky-600)] dark:border-sky-300 dark:bg-sky-300/10'
                  : 'border-neutral-300 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800',
              )}
            >
              <Icon size={16} className="mt-0.5 shrink-0" />
              <span>
                <span className="font-medium">{title}</span>
                <span className="block text-xs text-neutral-500">{sub}</span>
              </span>
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1 text-[13px]">
          <span className="text-neutral-500">Modello di embedding</span>
          {memory.backend === 'transformers' ? (
            <select className={input} value={memory.transformersModel} onChange={(e) => void setMemory({ transformersModel: e.target.value })}>
              {TRANSFORMERS_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} · {m.note}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input className={input} list="ollama-embed-models" value={memory.ollamaModel} onChange={(e) => void setMemory({ ollamaModel: e.target.value.trim() })} />
              <datalist id="ollama-embed-models">
                {OLLAMA_MODELS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </>
          )}
        </label>

        {memory.rag && (
          <div className="flex flex-col gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            {loading ? (
              <div className="flex flex-col gap-1.5 text-[13px]" role="status">
                <span className="flex items-center gap-1.5">
                  <Loader2 size={13} className="animate-spin" /> Scarico il modello… {mb(status?.loaded)}
                  {status?.total ? ` di ${mb(status.total)}` : ''}
                </span>
                <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div className="h-full rounded-full bg-sky-600 transition-[width]" style={{ width: `${status?.total ? (100 * (status.loaded ?? 0)) / status.total : 5}%` }} />
                </div>
              </div>
            ) : status?.state === 'error' ? (
              <p className="flex items-start gap-1.5 text-[13px] text-red-700 dark:text-red-400" role="alert">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {status.error} Uso la ricerca per parole finché non si risolve.
              </p>
            ) : null}
            {index && (
              <div className="flex flex-col gap-1.5 text-[13px]">
                <span className="flex items-center gap-1.5">
                  {pct === 100 ? <Check size={14} className="text-green-600" /> : status?.state === 'indexing' ? <Loader2 size={13} className="animate-spin" /> : null}
                  {index.total
                    ? `${index.indexed.toLocaleString('it-IT')} / ${index.total.toLocaleString('it-IT')} risposte indicizzate`
                    : 'Nessuna risposta da indicizzare ancora'}
                </span>
                {index.total > 0 && pct < 100 && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <div className="h-full rounded-full bg-green-600 transition-[width]" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button className={btn} onClick={() => void rebuild()}>
                <RefreshCw size={12} /> Ricalcola indice
              </button>
              {memory.backend === 'transformers' && (
                <button className={btn} onClick={() => void deleteModel()}>
                  <Trash2 size={12} /> Elimina modello
                </button>
              )}
            </div>
          </div>
        )}
        {notice && <p className="text-xs text-neutral-600 dark:text-neutral-400">{notice}</p>}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13px]">
            <span className="font-medium">Svuota la memoria</span>
            <span className="block text-xs text-neutral-500">Elimina risposte, reazioni, valutazioni, regole apprese, indice e sintesi del profilo. I post raccolti restano.</span>
          </span>
          {confirmClear ? (
            <span className="flex shrink-0 gap-2">
              <button
                className={cx(btn, 'border-red-600 text-red-600 hover:bg-red-50 dark:border-red-400 dark:text-red-400')}
                onClick={() => void Promise.all([clearMemory(), preferenceItem.setValue({})]).then(() => setConfirmClear(false))}
              >
                Sì, elimina tutto
              </button>
              <button className={btn} onClick={() => setConfirmClear(false)}>
                Annulla
              </button>
            </span>
          ) : (
            <button className={cx(btn, 'shrink-0')} onClick={() => setConfirmClear(true)}>
              <Trash2 size={12} /> Svuota
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
