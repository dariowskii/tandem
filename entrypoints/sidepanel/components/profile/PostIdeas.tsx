import { Copy, ImageIcon, Loader2, PenLine, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { imageSearchUrl, postIdeasItem, type PostIdea } from '@/lib/post-ideas-store';
import { btn, btnPrimary, cx, input, useStorageItem } from '@/lib/ui';
import { Carousel } from '../Carousel';
import { WRITING_CSS, WRITING_SVG } from '@/lib/writing-animation';

/** Apre il box «Crea post» di LinkedIn. */
const COMPOSER_URL = 'https://www.linkedin.com/feed/?shareActive=true';

function IdeaCard({ idea }: { idea: PostIdea }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async (thenOpen: boolean) => {
    await navigator.clipboard.writeText(idea.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
    if (thenOpen) void browser.tabs.create({ url: COMPOSER_URL });
  };
  return (
    <article className="rounded-lg p-3 shadow-[inset_0_0_0_1px_rgba(140,140,140,.3)]" style={{ animation: 'ix-rise 280ms cubic-bezier(.16,1,.3,1) both' }}>
      <h4 className="text-[13px] font-semibold">{idea.title}</h4>
      {idea.angle && <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">{idea.angle}</p>}
      <p className={cx('mt-2 text-xs leading-relaxed whitespace-pre-wrap', !open && 'line-clamp-5')}>{idea.text}</p>
      <button className="mt-0.5 text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 hover:underline dark:hover:text-neutral-100" onClick={() => setOpen(!open)}>
        {open ? t('panel.ideas.showLess') : t('panel.ideas.showAll')}
      </button>
      {idea.image.description && (
        <p className="mt-2 flex gap-1.5 rounded-md bg-neutral-50 px-2 py-1.5 text-[11px] leading-snug text-neutral-700 dark:bg-neutral-950 dark:text-neutral-300">
          <ImageIcon size={12} className="mt-px shrink-0 text-teal-700 dark:text-teal-300" />
          <span>
            {idea.image.description}{' '}
            {idea.image.searchQuery && (
              <a className="font-semibold whitespace-nowrap text-sky-700 hover:underline dark:text-sky-300" href={imageSearchUrl(idea.image.searchQuery)} target="_blank" rel="noopener noreferrer">
                {t('panel.ideas.searchImages')}
              </a>
            )}
          </span>
        </p>
      )}
      {idea.basedOn && <p className="mt-1.5 text-[11px] text-neutral-500">{t('panel.ideas.basedOn', { reason: idea.basedOn })}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={btnPrimary} onClick={() => void copy(true)}>
          <PenLine size={12} /> {t('panel.ideas.copyAndWrite')}
        </button>
        <button className={btn} onClick={() => void copy(false)}>
          <Copy size={12} /> {copied ? t('panel.ideas.copied') : t('panel.ideas.copy')}
        </button>
      </div>
    </article>
  );
}

/** Idee per un nuovo post, dalle attività recenti (stesse del pulsante «Idee» nel box di LinkedIn). */
export function PostIdeas() {
  const [last] = useStorageItem(postIdeasItem);
  const [hint, setHint] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const generate = async () => {
    setState({ busy: true, error: null });
    try {
      const res = (await browser.runtime.sendMessage({ type: 'ideas:generate', hint })) as { ok: boolean; error?: string } | undefined;
      setState({ busy: false, error: res?.ok ? null : (res?.error ?? t('panel.ideas.noResponse')) });
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
  return (
    <section className="rounded-lg bg-white p-3 shadow-[0_0_0_1px_rgba(140,140,140,.2)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]">
      <div className="mb-1 flex items-center gap-2">
        <Sparkles size={15} className="shrink-0 text-sky-700 dark:text-sky-300" />
        <h3 className="text-[14px] font-semibold">{t('panel.ideas.title')}</h3>
      </div>
      <p className="mb-2.5 text-xs text-neutral-600 dark:text-neutral-400">{t('panel.ideas.sub')}</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <input className={cx(input, 'min-w-0 flex-1 text-[13px]')} value={hint} onChange={(e) => setHint(e.target.value)} placeholder={t('panel.ideas.hintPlaceholder')} aria-label={t('panel.ideas.hintPlaceholder')} />
        <button className={cx(btnPrimary, 'shrink-0')} type="submit" disabled={state.busy}>
          {state.busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {state.busy ? t('panel.ideas.generating') : t('panel.ideas.generate')}
        </button>
      </form>
      {state.error && (
        <p className="mt-2 text-[11px] text-red-600 dark:text-red-400" role="alert">
          {t('panel.ideas.failed', { error: state.error })}
        </p>
      )}
      {state.busy && (
        <div className="mt-3 flex flex-col items-center gap-2" role="status">
          <style>{WRITING_CSS}</style>
          <div className="w-full" dangerouslySetInnerHTML={{ __html: WRITING_SVG }} />
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">{t('panel.ideas.writing')}</p>
        </div>
      )}
      {!state.busy && last?.ideas.length ? (
        <div className="mt-3">
          <Carousel key={last.at} label={t('panel.ideas.title')} slideLabel={(n, total) => t('panel.ideas.slide', { n, total })}>
            {last.ideas.map((idea, i) => (
              <IdeaCard key={`${last.at}-${i}`} idea={idea} />
            ))}
          </Carousel>
        </div>
      ) : null}
    </section>
  );
}
