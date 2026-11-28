import { FileDown, Loader2, Palette, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cvDraftItem, type Cv, type CvDraft } from '@/lib/cv';
import { getLocale, t } from '@/lib/i18n';
import { linkedinProfilesItem, type LinkedInProfileData } from '@/lib/linkedin-profile';
import { btn, btnPrimary, cx, useStorageItem } from '@/lib/ui';

function ago(at: number): string {
  const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
  const min = Math.round((at - Date.now()) / 60_000);
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return rtf.format(h, 'hour');
  return rtf.format(Math.round(h / 24), 'day');
}

const FONTS = {
  sans: '-apple-system, system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif',
};

/** Foglio A4: tre impaginazioni fisse, l'AI sceglie solo quale, il font e il colore d'accento. */
function Sheet({ cv, linkedin }: { cv: Cv; linkedin: LinkedInProfileData | null }) {
  const { layout, font, accent } = cv.theme;
  const compact = layout === 'compact';
  const modern = layout === 'modern';
  const style = { '--accent': accent, fontFamily: FONTS[font] } as CSSProperties;
  return (
    <article
      className={cx(
        'cv-sheet mx-auto bg-white text-[#1b1f23] shadow-[0_1px_3px_rgba(0,0,0,.12),0_12px_40px_rgba(0,0,0,.12)] outline-none print:shadow-none',
        compact ? 'text-[9.5pt] leading-[1.38]' : 'text-[10.5pt] leading-[1.45]',
      )}
      style={style}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      aria-label={t('cv.sheetLabel')}
    >
      <header className={cx(modern ? 'mb-5 border-l-[6px] border-[var(--accent)] pl-4' : layout === 'classic' ? 'mb-5 text-center' : 'mb-3')}>
        <h1 className={cx('font-bold tracking-tight', compact ? 'text-[20pt]' : 'text-[24pt]', modern && 'text-[var(--accent)]')} style={{ lineHeight: 1.1 }}>
          {cv.name}
        </h1>
        {cv.title && <p className={cx('mt-1 font-medium', compact ? 'text-[11pt]' : 'text-[12.5pt]', !modern && 'text-[var(--accent)]')}>{cv.title}</p>}
        <p className="mt-1.5 text-[9pt] text-[#5e6670]">
          {[cv.location, t('cv.contactsPlaceholder'), linkedin?.url.replace(/^https:\/\/www\./, '')].filter(Boolean).join('  ·  ')}
        </p>
      </header>
      {cv.summary && <p className={cx(compact ? 'mb-3' : 'mb-5', layout === 'classic' && 'text-center')}>{cv.summary}</p>}
      {cv.sections.map((s, si) => (
        <section key={si} className={cx('cv-section', compact ? 'mb-3' : 'mb-5')}>
          <h2
            className={cx(
              'mb-2 font-bold uppercase tracking-[.08em] text-[var(--accent)]',
              compact ? 'text-[9pt]' : 'text-[10pt]',
              layout === 'classic' ? 'border-b border-[var(--accent)] pb-1' : modern ? 'flex items-center gap-2 after:h-px after:flex-1 after:bg-[#d9dde1]' : '',
            )}
          >
            {s.title}
          </h2>
          {s.items.map((it, ii) => (
            <div key={ii} className={cx('cv-item', compact ? 'mb-1.5' : 'mb-2.5')}>
              {(it.heading || it.meta) && (
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-semibold">
                    {it.heading}
                    {it.subheading && <span className="font-normal text-[#3d454d]"> · {it.subheading}</span>}
                  </span>
                  {it.meta && <span className="shrink-0 text-[9pt] text-[#5e6670]">{it.meta}</span>}
                </div>
              )}
              {it.text && <p className="mt-0.5">{it.text}</p>}
              {it.bullets.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 marker:text-[var(--accent)]">
                  {it.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}

/**
 * Curriculum generato dal profilo LinkedIn importato, nello stile scelto
 * nelle impostazioni. Il foglio è modificabile prima di salvarlo in PDF
 * (dialogo di stampa del browser).
 */
export default function App() {
  const [draft] = useStorageItem(cvDraftItem);
  const [profiles] = useStorageItem(linkedinProfilesItem);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const asked = useRef(false);
  const linkedin = profiles ? (Object.values(profiles).sort((a, b) => b.syncedAt - a.syncedAt)[0] ?? null) : undefined;
  const current: CvDraft | null = draft && linkedin && draft.key === linkedin.key ? draft : null;

  const generate = async () => {
    setState({ busy: true });
    try {
      const res = (await browser.runtime.sendMessage({ type: 'cv:generate' })) as { ok: boolean; error?: string } | undefined;
      if (!res?.ok) throw new Error(res?.error ?? t('cv.noResponse'));
      setState({ busy: false });
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : String(err) });
    }
  };

  // Aperta dal pulsante «Genera CV»: se non c'è ancora un CV per questo profilo, si genera subito (una volta).
  useEffect(() => {
    if (asked.current || draft === undefined || linkedin === undefined) return;
    asked.current = true;
    if (linkedin && !current) void generate();
  }, [draft, linkedin, current]);

  useEffect(() => {
    document.title = current ? `${current.cv.name} · CV` : t('cv.pageTitle');
  }, [current]);

  return (
    <div className="min-h-screen">
      <style>{`
        .cv-sheet { width: 210mm; min-height: 297mm; padding: 16mm 17mm; box-sizing: border-box; }
        /* Stampa: i margini li dà la pagina (ogni pagina, non solo la prima), il foglio non aggiunge spazio. */
        @page { size: A4; margin: 15mm 17mm 16mm; }
        @media print {
          html, body { background: #fff !important; }
          .cv-sheet { width: auto !important; min-height: 0 !important; padding: 0 !important; margin: 0 !important; }
          .cv-item, .cv-sheet header, .cv-sheet li { break-inside: avoid; }
          /* Un titolo di sezione non resta da solo in fondo alla pagina. */
          .cv-section h2 { break-after: avoid; break-inside: avoid; }
          .cv-sheet p { orphans: 3; widows: 3; }
        }
      `}</style>
      <div className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur print:hidden dark:border-neutral-800 dark:bg-neutral-900/90">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">{t('cv.pageTitle')}</div>
            <div className="truncate text-xs text-neutral-500">
              {current
                ? t('cv.generated', { when: ago(current.at), synced: linkedin ? ago(linkedin.syncedAt) : '–' })
                : linkedin
                  ? t('cv.fromProfile', { name: linkedin.name })
                  : t('cv.noProfileShort')}
            </div>
          </div>
          <a className={btn} href={browser.runtime.getURL('/options.html#cv')} target="_blank" rel="noreferrer">
            <Palette size={13} /> {t('cv.style')}
          </a>
          {linkedin && (
            <button className={btn} onClick={() => void generate()} disabled={state.busy}>
              {state.busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} {current ? t('cv.regenerate') : t('cv.generate')}
            </button>
          )}
          <button className={btnPrimary} onClick={() => window.print()} disabled={!current || state.busy}>
            <FileDown size={13} /> {t('cv.savePdf')}
          </button>
        </div>
      </div>

      <main className="px-4 py-8 print:p-0">
        {state.error && (
          <p className="mx-auto mb-4 max-w-[210mm] rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-800 print:hidden dark:bg-red-950 dark:text-red-200" role="alert">
            {state.error}
          </p>
        )}
        {linkedin === null ? (
          <div className="mx-auto max-w-md rounded-lg bg-white p-6 text-center text-[13px] shadow-[0_0_0_1px_rgba(140,140,140,0.2)] dark:bg-neutral-900">
            <p className="font-semibold">{t('cv.emptyTitle')}</p>
            <p className="mt-1 text-neutral-600 dark:text-neutral-400">{t('cv.emptyText')}</p>
          </div>
        ) : state.busy && !current ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-[13px] text-neutral-600 dark:text-neutral-400" role="status">
            <Loader2 size={22} className="animate-spin text-sky-700" />
            {t('cv.writing')}
          </div>
        ) : current ? (
          <>
            <p className="mx-auto mb-3 max-w-[210mm] text-xs text-neutral-500 print:hidden">{t('cv.editHint')}</p>
            <div className={cx(state.busy && 'opacity-50 transition-opacity')}>
              <Sheet key={current.at} cv={current.cv} linkedin={linkedin ?? null} />
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
