import { Check, Eye, History, Loader2, PenLine, RotateCcw, Sparkles } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { savePersona } from '@/lib/persona';
import { PERSONA_SECTIONS, personaHistoryItem, type PersonaVersion } from '@/lib/persona-store';
import type { Profile } from '@/lib/profiles';
import { btn, btnPrimary, cx, useStorageItem } from '@/lib/ui';

/** Bozza iniziale con le sezioni da riempire, nella lingua dell'interfaccia. */
const template = () => PERSONA_SECTIONS.map((s) => `## ${t(`options.persona.sections.${s}`)}\n- \n`).join('\n');

function ago(at: number): string {
  const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
  const min = Math.round((at - Date.now()) / 60_000);
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return rtf.format(h, 'hour');
  return rtf.format(Math.round(h / 24), 'day');
}

/** Grassetto e codice in linea: il minimo per leggere la persona senza il Markdown grezzo. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : part.startsWith('`') && part.endsWith('`') ? (
      <code key={i} className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Anteprima Markdown essenziale: titoli, elenchi e paragrafi. */
function Preview({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length} className="my-1 list-disc space-y-0.5 pl-5">{list.map((li, i) => <li key={i}>{inline(li)}</li>)}</ul>);
    list = [];
  };
  for (const line of text.split('\n')) {
    const m = /^(#{1,3})\s+(.*)$/.exec(line);
    if (m) {
      flush();
      blocks.push(<h4 key={blocks.length} className={cx('mt-3 font-semibold first:mt-0', m[1]!.length === 1 ? 'text-base' : 'text-[14px]')}>{inline(m[2]!)}</h4>);
    } else if (/^\s*[-*]\s+/.test(line)) list.push(line.replace(/^\s*[-*]\s+/, ''));
    else if (line.trim()) {
      flush();
      blocks.push(<p key={blocks.length} className="my-1">{inline(line)}</p>);
    } else flush();
  }
  flush();
  return <div className="min-h-64 rounded-md border border-neutral-300 bg-white p-3 text-[13px] leading-relaxed dark:border-neutral-700 dark:bg-neutral-900">{blocks}</div>;
}

/**
 * User persona del profilo: un documento Markdown che l'utente scrive e l'AI
 * rifinisce (ogni giorno, se permesso, o su richiesta). Le versioni precedenti
 * restano disponibili per vedere cosa è cambiato e tornare indietro.
 */
export function PersonaEditor({ profile, update }: { profile: Profile; update: (patch: Partial<Profile>) => Promise<void> }) {
  const [history] = useStorageItem(personaHistoryItem);
  const [draft, setDraft] = useState(profile.persona);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [ai, setAi] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; msg?: string }>({ state: 'idle' });
  const [showHistory, setShowHistory] = useState(false);
  const [viewing, setViewing] = useState<PersonaVersion | null>(null);
  const dirty = draft !== profile.persona;

  // Persona cambiata altrove (AI, ripristino, altro profilo): si aggiorna la bozza se non ci sono modifiche in corso.
  const [seen, setSeen] = useState(profile.persona);
  useEffect(() => {
    if (profile.persona !== seen) {
      if (draft === seen) setDraft(profile.persona);
      setSeen(profile.persona);
    }
  }, [profile.persona, seen, draft]);
  useEffect(() => {
    setDraft(profile.persona);
    setSeen(profile.persona);
    setViewing(null);
  }, [profile.id]);

  const versions = history?.[profile.id] ?? [];

  const runAi = async () => {
    setAi({ state: 'busy' });
    try {
      const res = (await browser.runtime.sendMessage({ type: 'persona:update', force: true })) as { ok: boolean; changed?: boolean; summary?: string; error?: string } | undefined;
      if (!res?.ok) throw new Error(res?.error ?? t('options.persona.noResponse'));
      setAi({ state: 'done', msg: res.changed ? res.summary || t('options.persona.aiChanged') : t('options.persona.aiUnchanged') });
    } catch (err) {
      setAi({ state: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[14px] font-semibold">{t('options.persona.title')}</div>
          <p className="mt-0.5 text-xs text-neutral-500">{t('options.persona.hint')}</p>
        </div>
        <div className="flex rounded-full bg-neutral-100 p-0.5 text-xs dark:bg-neutral-800" role="tablist">
          {(['edit', 'preview'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cx('flex items-center gap-1 rounded-full px-3 py-1 font-semibold', mode === m ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-950 dark:text-neutral-100' : 'text-neutral-500')}
            >
              {m === 'edit' ? <PenLine size={12} /> : <Eye size={12} />} {t(`options.persona.${m}`)}
            </button>
          ))}
        </div>
      </div>

      {viewing ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <span>{t('options.persona.viewing', { when: ago(viewing.at), by: t(`options.persona.by.${viewing.by}`) })}</span>
            <span className="flex gap-2">
              <button
                className={btn}
                onClick={() => {
                  void savePersona(profile.id, viewing.text, 'user');
                  setViewing(null);
                }}
              >
                <RotateCcw size={12} /> {t('options.persona.restore')}
              </button>
              <button className={btn} onClick={() => setViewing(null)}>
                {t('options.persona.close')}
              </button>
            </span>
          </div>
          <Preview text={viewing.text} />
        </div>
      ) : mode === 'edit' ? (
        <textarea
          className="min-h-64 w-full resize-y rounded-md border border-neutral-400 bg-white p-3 font-mono text-[13px] leading-relaxed outline-none focus:border-sky-600 focus:shadow-[0_0_0_1px_var(--color-sky-600)] dark:border-neutral-500 dark:bg-neutral-900"
          value={draft}
          placeholder={t('options.persona.placeholder')}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck
          aria-label={t('options.persona.title')}
        />
      ) : (
        <Preview text={draft || t('options.persona.empty')} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {dirty && (
          <>
            <button className={btnPrimary} onClick={() => void savePersona(profile.id, draft, 'user')}>
              <Check size={13} /> {t('options.persona.save')}
            </button>
            <button className={btn} onClick={() => setDraft(profile.persona)}>
              {t('options.persona.discard')}
            </button>
          </>
        )}
        {!draft.trim() && (
          <button className={btn} onClick={() => setDraft(template())}>
            {t('options.persona.template')}
          </button>
        )}
        <button className={btn} onClick={() => void runAi()} disabled={ai.state === 'busy' || dirty} title={dirty ? t('options.persona.saveFirst') : undefined}>
          {ai.state === 'busy' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          {ai.state === 'busy' ? t('options.persona.aiBusy') : profile.persona.trim() ? t('options.persona.aiUpdate') : t('options.persona.aiDraft')}
        </button>
        {versions.length > 0 && (
          <button className={btn} onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
            <History size={12} /> {t('options.persona.history', { count: versions.length })}
          </button>
        )}
        <span className="ml-auto text-xs text-neutral-500">
          {profile.personaUpdatedAt ? t('options.persona.updated', { when: ago(profile.personaUpdatedAt), by: t(`options.persona.by.${profile.personaUpdatedBy ?? 'user'}`) }) : null}
        </span>
      </div>
      {ai.msg && (
        <p className={cx('text-xs', ai.state === 'error' ? 'text-red-700 dark:text-red-400' : 'text-green-700 dark:text-green-400')} role="status">
          {ai.msg}
        </p>
      )}

      {showHistory && (
        <ul className="divide-y divide-neutral-200 rounded-md border border-neutral-200 text-xs dark:divide-neutral-800 dark:border-neutral-800">
          {versions.map((v, i) => (
            <li key={`${v.at}-${i}`} className="flex items-start gap-3 px-3 py-2">
              <span className={cx('mt-0.5 shrink-0 rounded px-1.5 py-px text-[10px] font-semibold', v.by === 'ai' ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200' : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300')}>
                {t(`options.persona.by.${v.by}`)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-neutral-500">{ago(v.at)}</span>
                {v.summary && <span className="block text-neutral-700 dark:text-neutral-300">{v.summary}</span>}
              </span>
              <button className="shrink-0 font-semibold text-sky-700 hover:underline dark:text-sky-300" onClick={() => setViewing(v)}>
                {t('options.persona.view')}
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" className="mt-0.5" checked={profile.personaAuto} onChange={(e) => void update({ personaAuto: e.target.checked })} />
        <span>
          <span className="font-medium">{t('options.persona.auto')}</span>
          <span className="block text-xs text-neutral-500">{t('options.persona.autoHint')}</span>
        </span>
      </label>
    </div>
  );
}
