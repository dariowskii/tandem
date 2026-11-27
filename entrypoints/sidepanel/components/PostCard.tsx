import { Languages, Loader2, Bookmark, BookmarkCheck, Check, Copy, ExternalLink, Lightbulb, MoreHorizontal, RefreshCw, Repeat2, RotateCcw, Target, X } from 'lucide-react';
import { useState } from 'react';
import { updatePosts, type PostRecord } from '@/lib/db';
import { t } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messaging';
import { avatarTint, btnGhost, btnPrimary, cx, initials, input } from '@/lib/ui';
import { REACTION_LABELS } from './reactions';
import { RelationBadge, useRelation } from './relations';

const open = (url: string) => void browser.tabs.create({ url });
const setUserState = (urn: string, userState: PostRecord['userState']) => updatePosts([urn], () => ({ userState }));

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <div
      className={cx('flex shrink-0 items-center justify-center rounded-full text-xs font-semibold', avatarTint(name))}
      style={{ width: size, height: size }}
    >
      {initials(name)}
    </div>
  );
}

/** Rilevanza come barretta + numero: si legge a colpo d'occhio anche in liste lunghe. */
function Relevance({ value }: { value: number }) {
  const color = value >= 75 ? 'bg-green-500' : value >= 50 ? 'bg-amber-500' : 'bg-neutral-400';
  return (
    <div className="flex shrink-0 items-center gap-1.5" title={t('panel.card.relevance', { value })}>
      <div className="h-1.5 w-10 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
        <div className={cx('h-full rounded-full', color)} style={{ width: `${value}%` }} />
      </div>
      <span className="w-6 text-right text-xs font-medium tabular-nums">{value}</span>
    </div>
  );
}

export function Meta({ rec }: { rec: PostRecord }) {
  const relation = useRelation(rec);
  return (
    <div className="min-w-0 flex-1">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[13px] font-medium">{rec.post.authorName}</span>
        <RelationBadge relation={relation} />
      </div>
      <div className="truncate text-[11px] text-neutral-500">
        {[rec.post.authorHeadline, rec.post.postedAgo].filter(Boolean).join(' · ')}
      </div>
    </div>
  );
}

/** Testo del post; per le ricondivisioni, il commento di chi condivide e il post originale citato. */
export function PostBody({ post, clamp = 3 }: { post: PostRecord['post']; clamp?: 2 | 3 }) {
  if (!post.reshare) return <Excerpt text={post.text} clamp={clamp} />;
  return (
    <div className="flex flex-col gap-1.5">
      {post.text && <Excerpt text={post.text} clamp={2} />}
      <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-2 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="mb-1 flex items-center gap-1 truncate text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
          <Repeat2 size={11} className="shrink-0" /> {post.reshare.authorName}
          {post.reshare.authorHeadline && <span className="truncate font-normal text-neutral-500">· {post.reshare.authorHeadline}</span>}
        </p>
        <Excerpt text={post.reshare.text} clamp={clamp} />
      </div>
    </div>
  );
}

function Excerpt({ text, clamp = 3 }: { text: string; clamp?: 2 | 3 }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > (clamp === 2 ? 140 : 220);
  return (
    <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
      <span className={cx(!expanded && (clamp === 2 ? 'line-clamp-2' : 'line-clamp-3'))}>{text}</span>
      {long && (
        <button className="mt-0.5 block text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100" onClick={() => setExpanded(!expanded)}>
          {expanded ? t('panel.card.showLess') : t('panel.card.showMore')}
        </button>
      )}
    </p>
  );
}

/** Copia il testo e apre il post: il gesto che l'utente fa per ogni proposta. */
function useCopyOpen(rec: PostRecord) {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    // Ogni risposta copiata per essere usata entra nella libreria (con il suo contesto).
    void sendToBackground({ type: 'answer:used', urn: rec.urn, text });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return {
    copied,
    copy,
    copyAndOpen: async (text: string) => {
      await copy(text);
      open(rec.post.url);
    },
  };
}

/**
 * Compare quando la bozza è stata scritta o modificata a mano: propone di
 * salvarla come esempio di qualità da cui l'AI prenderà spunto.
 */
function SaveExample({ rec, text, visible }: { rec: PostRecord; text: string; visible: boolean }) {
  const [state, setState] = useState<'idle' | 'saved'>('idle');
  const [savedText, setSavedText] = useState<string | null>(null);
  if (savedText !== null && savedText !== text && state === 'saved') setState('idle');
  if (!visible && state === 'idle') return null;
  const saved = state === 'saved' && savedText === text;
  return (
    <button
      type="button"
      onClick={() => {
        if (saved) return;
        void sendToBackground({ type: 'answer:save', urn: rec.urn, text });
        setSavedText(text);
        setState('saved');
      }}
      title={saved ? t('panel.card.savedTitle') : t('panel.card.saveExampleTitle')}
      className={cx(
        'absolute top-1.5 right-1.5 z-10 inline-flex items-center gap-1 overflow-hidden rounded-full px-2 py-1 text-[10px] font-semibold shadow-sm',
        'animate-[ix-pop_.45s_cubic-bezier(.16,1,.3,1)] transition-[background-color,color,transform] duration-300 active:scale-95',
        saved
          ? 'bg-emerald-600 text-white'
          : 'bg-amber-400 text-amber-950 hover:bg-amber-300 dark:bg-amber-500 dark:text-amber-950',
      )}
    >
      {saved ? <BookmarkCheck size={11} className="animate-[ix-pop_.4s_ease]" /> : <Bookmark size={11} />}
      <span className="whitespace-nowrap">{saved ? t('panel.card.saved') : t('panel.card.saveExample')}</span>
    </button>
  );
}

function SecondaryActions({ rec, onCopy, copied }: { rec: PostRecord; onCopy?: () => void; copied?: boolean }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="relative flex items-center">
      {onCopy && (
        <button className={btnGhost} aria-label={t('panel.card.copy')} title={copied ? t('panel.card.copiedTitle') : t('panel.card.copyTitle')} onClick={onCopy}>
          {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
        </button>
      )}
      <button className={btnGhost} aria-label={t('panel.card.done')} title={t('panel.card.doneTitle')} onClick={() => void setUserState(rec.urn, 'done')}>
        <Check size={14} />
      </button>
      <button className={btnGhost} aria-label={t('panel.card.moreActions')} title={t('panel.card.moreActions')} onClick={() => setMenu(!menu)}>
        <MoreHorizontal size={14} />
      </button>
      {menu && (
        <div
          className="absolute right-0 bottom-full z-10 mb-1 w-44 overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-xs shadow-lg dark:border-neutral-800 dark:bg-neutral-900"
          onMouseLeave={() => setMenu(false)}
        >
          {[
            { icon: <ExternalLink size={13} />, label: rec.post.hasRealUrn ? t('panel.card.openPost') : t('panel.card.searchPost'), run: () => open(rec.post.url) },
            { icon: <RefreshCw size={13} />, label: t('panel.card.regenerate'), run: () => void sendToBackground({ type: 'post:regenerate', urn: rec.urn }) },
            { icon: <X size={13} />, label: t('panel.card.dismiss'), run: () => void setUserState(rec.urn, 'dismissed') },
          ].map((item) => (
            <button
              key={item.label}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
              onClick={() => {
                setMenu(false);
                item.run();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SuggestionCard({ rec }: { rec: PostRecord }) {
  const s = rec.suggestion!;
  const original = (s.action === 'comment' ? s.commentDraft : s.repostText) ?? '';
  const [draft, setDraft] = useState(rec.editedText ?? original);
  // Traduzione nella lingua del post: diventa la bozza attiva, «Mostra originale» torna indietro.
  const [translated, setTranslated] = useState(rec.translation && rec.editedText === rec.translation.text ? rec.translation : null);
  const [tr, setTr] = useState<{ busy: boolean; note: string | null; error: boolean }>({ busy: false, note: null, error: false });
  const translate = async (revert: boolean) => {
    if (draft !== (rec.editedText ?? original)) await updatePosts([rec.urn], () => ({ editedText: draft }));
    setTr({ busy: true, note: null, error: false });
    const res = (await browser.runtime.sendMessage({ type: 'draft:translate', urn: rec.urn, revert }).catch((e: unknown) => ({ ok: false, error: String(e) }))) as
      | { ok: boolean; text?: string; language?: string; same?: boolean; error?: string }
      | undefined;
    if (!res?.ok) return setTr({ busy: false, note: t('panel.translation.failed', { error: res?.error ?? '—' }), error: true });
    if (res.same) return setTr({ busy: false, note: t('panel.translation.same', { language: res.language ?? '' }), error: false });
    if (revert) {
      setDraft(res.text || original);
      setTranslated(null);
    } else {
      setDraft(res.text ?? draft);
      setTranslated({ text: res.text ?? draft, lang: '', language: res.language ?? '', from: draft });
    }
    setTr({ busy: false, note: null, error: false });
  };
  const { copied, copy, copyAndOpen } = useCopyOpen(rec);
  const save = () => {
    if (draft !== (rec.editedText ?? original)) void updatePosts([rec.urn], () => ({ editedText: draft }));
  };
  const reaction = s.reaction ? REACTION_LABELS[s.reaction] : null;

  return (
    <article className="group rounded-lg border border-neutral-200 bg-white p-3 transition-shadow hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
      {rec.post.context && <p className="mb-1.5 truncate text-[11px] text-neutral-500">{rec.post.context}</p>}
      <header className="mb-2 flex items-center gap-2.5">
        <Avatar name={rec.post.authorName} />
        <Meta rec={rec} />
        <Relevance value={s.relevance} />
      </header>
      <PostBody post={rec.post} />
      <p className="mt-2 flex gap-1.5 text-[11px] leading-snug text-neutral-500">
        <Lightbulb size={12} className="mt-px shrink-0 text-amber-500" />
        {s.reason}
      </p>
      {s.leadSignal && (
        <p className="mt-1 flex gap-1.5 rounded-md bg-violet-50 px-2 py-1 text-[11px] leading-snug text-violet-900 dark:bg-violet-950/60 dark:text-violet-200">
          <Target size={12} className="mt-px shrink-0" />
          <span>
            <span className="font-medium">{t('panel.card.leadSignal')}</span> {s.leadSignal}
          </span>
        </p>
      )}
      <div className="relative mt-2">
        <SaveExample rec={rec} text={draft} visible={draft.trim().length > 2 && draft.trim() !== original.trim() && draft.trim() !== translated?.text.trim()} />
        {s.action === 'comment' ? (
          <textarea
            aria-label={t('panel.card.commentDraft')}
            className={cx(input, 'min-h-16 resize-y pr-2 text-[13px] leading-relaxed [field-sizing:content]', draft.trim() !== original.trim() && 'pt-8')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
          />
        ) : (
          <textarea
            aria-label={t('panel.card.repostText')}
            rows={2}
            className={cx(input, 'min-h-10 resize-y text-[13px] leading-relaxed [field-sizing:content]', draft.trim() !== original.trim() && 'pt-8')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
          />
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500">
        {translated ? (
          <>
            <span>{t('panel.translation.translated', { language: translated.language })}</span>
            <button className="font-semibold text-sky-700 hover:underline disabled:opacity-50 dark:text-sky-300" disabled={tr.busy} onClick={() => void translate(true)}>
              {t('panel.translation.original')}
            </button>
          </>
        ) : (
          <button className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline disabled:cursor-progress disabled:opacity-60 dark:text-sky-300" disabled={tr.busy} onClick={() => void translate(false)}>
            {tr.busy ? <Loader2 size={11} className="animate-spin" /> : <Languages size={11} />}
            {tr.busy ? t('panel.translation.translating') : t('panel.translation.translate')}
          </button>
        )}
        {tr.note && <span className={cx(tr.error && 'text-red-600 dark:text-red-400')}>{tr.note}</span>}
      </div>
      <footer className="mt-2 flex items-center gap-2">
        <button className={btnPrimary} onClick={() => void copyAndOpen(draft)}>
          <Copy size={12} /> {copied ? t('panel.card.copyOpening') : t('panel.card.copyAndOpen')}
        </button>
        {reaction && (
          <span className="truncate text-[11px] text-neutral-500" title={t('panel.card.reactionTitle')}>
            + {reaction.emoji} {reaction.label}
          </span>
        )}
        <span className="flex-1" />
        <SecondaryActions rec={rec} onCopy={() => void copy(draft)} copied={copied} />
      </footer>
    </article>
  );
}

export function ReactionRow({ rec }: { rec: PostRecord }) {
  const s = rec.suggestion!;
  const relation = useRelation(rec);
  const reaction = REACTION_LABELS[s.reaction ?? 'like'];
  return (
    <article className="flex items-center gap-2.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 dark:border-neutral-800 dark:bg-neutral-900">
      <button
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-lg hover:scale-105 dark:bg-amber-950"
        title={t('panel.card.reactionOpenTitle', { reaction: reaction.label })}
        onClick={() => open(rec.post.url)}
      >
        {reaction.emoji}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium">{rec.post.authorName}</span>
          <RelationBadge relation={relation} />
          <span className="shrink-0 text-[11px] text-neutral-500">· {reaction.label}</span>
        </div>
        <p className="truncate text-[11px] text-neutral-500" title={s.reason}>
          {rec.post.reshare ? `🔁 ${rec.post.reshare.authorName}: ${rec.post.reshare.text}` : rec.post.text}
        </p>
      </div>
      <button className={btnGhost} aria-label={t('panel.history.openPost')} title={t('panel.history.openPostTitle')} onClick={() => open(rec.post.url)}>
        <ExternalLink size={14} />
      </button>
      <button className={btnGhost} aria-label={t('panel.card.done')} title={t('panel.card.doneTitle')} onClick={() => void setUserState(rec.urn, 'done')}>
        <Check size={14} />
      </button>
    </article>
  );
}

const STATE_BADGE: Record<string, { cls: string }> = {
  collected: { cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300' },
  pending: { cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  analyzed: { cls: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300' },
  filtered: { cls: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-500' },
  error: { cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
};

export function HistoryRow({ rec }: { rec: PostRecord }) {
  const s = rec.suggestion;
  const badge = STATE_BADGE[rec.state]!;
  const detail = s
    ? t(rec.userState === 'done' ? 'panel.history.detailDone' : rec.userState === 'dismissed' ? 'panel.history.detailDismissed' : 'panel.history.detail', {
        action: t(`panel.action.${s.action}`),
        relevance: s.relevance,
      })
    : rec.error;
  return (
    <div className="flex items-center gap-2.5 py-2">
      <Avatar name={rec.post.authorName} size={26} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium">{rec.post.authorName}</span>
          <span className={cx('shrink-0 rounded px-1.5 py-px text-[10px] font-medium', badge.cls)}>{t(`panel.state.${rec.state}`)}</span>
        </div>
        <p className="truncate text-[11px] text-neutral-500" title={detail ?? undefined}>
          {detail ?? (rec.post.text || rec.post.reshare?.text)}
        </p>
      </div>
      {rec.state === 'error' || rec.state === 'filtered' ? (
        <button className={btnGhost} aria-label={t('panel.history.reanalyze')} title={t('panel.history.reanalyze')} onClick={() => void sendToBackground({ type: 'post:regenerate', urn: rec.urn })}>
          <RotateCcw size={13} />
        </button>
      ) : (
        <button className={btnGhost} aria-label={t('panel.history.openPost')} title={t('panel.history.openPostTitle')} onClick={() => open(rec.post.url)}>
          <ExternalLink size={13} />
        </button>
      )}
    </div>
  );
}
