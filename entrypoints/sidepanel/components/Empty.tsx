import { CheckCheck, ExternalLink, Inbox, Loader2 } from 'lucide-react';
import { btn } from '@/lib/ui';

export function Empty({ kind, hidden, onShowHidden }: { kind: 'analyzing' | 'offFeed' | 'done' | 'waiting'; hidden: number; onShowHidden: () => void }) {
  const content = {
    analyzing: {
      icon: <Loader2 size={20} className="animate-spin text-sky-500" />,
      title: 'Sto analizzando i post che hai letto',
      body: 'Le proposte compaiono qui appena pronte.',
    },
    offFeed: {
      icon: <Inbox size={20} className="text-neutral-400" />,
      title: 'Nessuna proposta per ora',
      body: 'Apri il feed LinkedIn e scorri: analizzo i post che leggi.',
    },
    waiting: {
      icon: <Inbox size={20} className="text-neutral-400" />,
      title: 'Scorri il feed',
      body: 'Ogni post che resta visibile almeno un secondo viene analizzato.',
    },
    done: {
      icon: <CheckCheck size={20} className="text-green-500" />,
      title: 'Tutto fatto qui',
      body: 'Hai gestito tutte le proposte di questa sezione.',
    },
  }[kind];

  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
      {content.icon}
      <p className="mt-1 text-[13px] font-medium">{content.title}</p>
      <p className="text-xs text-neutral-500">{content.body}</p>
      {kind === 'offFeed' && (
        <button className={`${btn} mt-2`} onClick={() => void browser.tabs.update({ url: 'https://www.linkedin.com/feed/' })}>
          <ExternalLink size={12} /> Apri il feed
        </button>
      )}
      {hidden > 0 && (
        <button className="mt-2 text-xs text-sky-700 underline-offset-2 hover:underline dark:text-sky-400" onClick={onShowHidden}>
          Mostra {hidden} {hidden === 1 ? 'proposta' : 'proposte'} sotto la soglia
        </button>
      )}
    </div>
  );
}

/** Scheletro di card mentre l'analisi è in corso. */
export function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-full bg-neutral-200 dark:bg-neutral-800" />
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-1/2 rounded bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-2 w-3/4 rounded bg-neutral-100 dark:bg-neutral-900" />
        </div>
      </div>
      <div className="mt-3 space-y-1.5">
        <div className="h-2 rounded bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-2 w-5/6 rounded bg-neutral-100 dark:bg-neutral-900" />
      </div>
      <div className="mt-3 h-14 rounded-md bg-neutral-100 dark:bg-neutral-900" />
    </div>
  );
}
