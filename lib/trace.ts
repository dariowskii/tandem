import { storage } from 'wxt/utils/storage';

/**
 * Timeline delle attività della sessione: ogni azione (analisi, raccolta,
 * ricerca negli esempi, consiglio…) è un blocco con i suoi passaggi, per
 * capire cosa succede davvero. Vive in storage.session: il browser la
 * svuota da solo alla chiusura (l'utente può copiarla prima).
 */
export type TraceKind = 'batch' | 'capture' | 'comment' | 'persona' | 'synthesis' | 'cv' | 'ideas' | 'translate' | 'interaction';
export type TraceStatus = 'running' | 'ok' | 'warn' | 'error';

export interface TraceItem {
  /** Testo principale (una risposta trovata, un post, un risultato). */
  text: string;
  /** Riga secondaria (punteggio, origine, autore). */
  meta?: string;
}

export interface TraceStep {
  /** Chiave del passaggio (memory, semantic, model…), tradotta nell'interfaccia. */
  key: string;
  status: TraceStatus;
  ms?: number;
  /** Una riga di riepilogo (es. «3 esempi per 2 post, ricerca semantica»). */
  summary?: string;
  /** Gruppi di dettagli: titolo (es. la query di un post) e voci (gli esempi trovati). */
  groups?: { title: string; items: TraceItem[] }[];
}

export interface TraceRun {
  id: string;
  kind: TraceKind;
  at: number;
  title: string;
  status: TraceStatus;
  ms?: number;
  error?: string;
  steps: TraceStep[];
}

const MAX_RUNS = 200;
const MAX_TEXT = 280;

export const traceItem = storage.defineItem<TraceRun[]>('session:trace', { fallback: [] });

/** Scritture in fila: più azioni in parallelo non si sovrascrivono a vicenda. */
let chain: Promise<unknown> = Promise.resolve();
function mutate(fn: (runs: TraceRun[]) => TraceRun[]): Promise<void> {
  const next = chain.then(async () => {
    try {
      const runs = (await traceItem.getValue()) ?? [];
      await traceItem.setValue(fn(runs).slice(-MAX_RUNS));
    } catch {
      /* storage.session non disponibile (browser vecchi): la timeline resta vuota */
    }
  });
  chain = next;
  return next;
}

export const clip = (s: string | null | undefined, max = MAX_TEXT) => {
  const c = (s ?? '').replace(/\s+/g, ' ').trim();
  return c.length > max ? `${c.slice(0, max - 1)}…` : c;
};

/** Inizia un'azione; ritorna l'id per aggiungere passaggi e chiuderla. */
export function startRun(kind: TraceKind, title: string): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  void mutate((runs) => [...runs, { id, kind, at: Date.now(), title, status: 'running', steps: [] }]);
  return id;
}

export function addStep(id: string, step: TraceStep): Promise<void> {
  return mutate((runs) => runs.map((r) => (r.id === id ? { ...r, steps: [...r.steps, step] } : r)));
}

export function endRun(id: string, status: Exclude<TraceStatus, 'running'>, error?: string): Promise<void> {
  return mutate((runs) => runs.map((r) => (r.id === id ? { ...r, status, ms: Date.now() - r.at, error: error ? clip(error, 400) : undefined } : r)));
}

/** Azione istantanea (un evento con i suoi dettagli). */
export function traceEvent(kind: TraceKind, title: string, steps: TraceStep[] = [], status: Exclude<TraceStatus, 'running'> = 'ok'): Promise<void> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return mutate((runs) => [...runs, { id, kind, at: Date.now(), title, status, ms: 0, steps }]);
}

/**
 * Post raccolti: gli arrivi ravvicinati (entro un minuto) si sommano nello
 * stesso blocco, per non riempire la timeline a ogni scroll.
 */
export function traceCapture(posts: { authorName: string; text: string }[], filtered: { author: string; reason: string }[]): Promise<void> {
  const now = Date.now();
  return mutate((runs) => {
    const last = runs[runs.length - 1];
    const items: TraceItem[] = posts.map((p) => ({ text: clip(p.text, 140), meta: p.authorName }));
    const skipped: TraceItem[] = filtered.map((f) => ({ text: f.reason, meta: f.author }));
    if (last?.kind === 'capture' && now - last.at < 60_000) {
      const step = last.steps[0] ?? { key: 'capture', status: 'ok' as const, groups: [] };
      const [kept, out] = [step.groups?.[0]?.items ?? [], step.groups?.[1]?.items ?? []];
      const merged: TraceStep = {
        ...step,
        groups: [
          { title: 'captured', items: [...kept, ...items].slice(-60) },
          { title: 'filtered', items: [...out, ...skipped].slice(-60) },
        ],
      };
      const count = (merged.groups![0]!.items.length) + (merged.groups![1]!.items.length);
      return [...runs.slice(0, -1), { ...last, title: String(count), steps: [merged] }];
    }
    return [
      ...runs,
      {
        id: `${now.toString(36)}-c`,
        kind: 'capture',
        at: now,
        title: String(items.length + skipped.length),
        status: 'ok',
        ms: 0,
        steps: [{ key: 'capture', status: 'ok', groups: [{ title: 'captured', items }, { title: 'filtered', items: skipped }] }],
      },
    ];
  });
}

/** Testo semplice da copiare (per chi vuole conservare la sessione prima di chiudere il browser). */
export function traceToText(runs: TraceRun[], fmt: (at: number) => string = (at) => new Date(at).toISOString()): string {
  return runs
    .map((r) => {
      const head = `[${fmt(r.at)}] ${r.kind} · ${r.title} · ${r.status}${r.ms ? ` · ${r.ms} ms` : ''}${r.error ? `\n  ! ${r.error}` : ''}`;
      const steps = r.steps.map((s) => {
        const groups = (s.groups ?? []).map((g) => `      ${g.title}\n${g.items.map((i) => `        - ${i.text}${i.meta ? ` (${i.meta})` : ''}`).join('\n')}`).join('\n');
        return `  > ${s.key} · ${s.status}${s.ms != null ? ` · ${s.ms} ms` : ''}${s.summary ? ` · ${s.summary}` : ''}${groups ? `\n${groups}` : ''}`;
      });
      return [head, ...steps].join('\n');
    })
    .join('\n\n');
}
