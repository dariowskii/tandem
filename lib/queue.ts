import { storage } from 'wxt/utils/storage';
import { retrieveExamples } from './memory';
import { listInteractions } from './memory/store';
import { styleRulesFor } from './memory/training';
import { exampleCandidates, ragSimilarity } from './memory/rag';
import { addStep, clip, endRun, startRun, type TraceItem } from './trace';
import { queryText } from './memory/index';
import { attachmentsFor } from './images';
import { pipelineItem, type PipelinePhase } from './pipeline';
export { pipelineItem };
import { getPost, getSnapshot, listPosts, updatePosts } from './db';
import { ConfigError, createProvider, RetryableError } from './providers';
import { getActiveProfile, getProviderConfig, settingsItem, statusItem, type RuntimeStatus } from './settings';
import type { RawPost } from './types';
import { t } from '@/lib/i18n';

/** Batch in volo da più di così si considera perso (worker terminato). */
export const STALE_INFLIGHT_MS = 2 * 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;
/** Backoff "infinito": la coda resta in pausa finché l'utente non riprova o cambia impostazioni. */
const PAUSED = Number.MAX_SAFE_INTEGER;

interface Inflight {
  urns: string[];
  startedAt: number;
}

export const queueItem = storage.defineItem<string[]>('local:queue', { fallback: [] });
export const inflightItem = storage.defineItem<Inflight | null>('local:inflight', { fallback: null });

const setPhase = (urns: string[], phase: PipelinePhase | null) => pipelineItem.setValue(phase ? { urns, phase, at: Date.now() } : null);
export const backoffItem = storage.defineItem<{ until: number; attempt: number }>('local:backoff', {
  fallback: { until: 0, attempt: 0 },
});

/** Ultimi eventi della coda, per la diagnostica nelle impostazioni. */
export interface QueueEvent {
  at: number;
  kind: 'batch' | 'ok' | 'retry' | 'paused' | 'error' | 'recovered' | 'unblock' | 'fallback' | 'index';
  detail: string;
}
export const queueLogItem = storage.defineItem<QueueEvent[]>('local:queueLog', { fallback: [] });

export async function logEvent(kind: QueueEvent['kind'], detail: string): Promise<void> {
  const log = await queueLogItem.getValue();
  await queueLogItem.setValue([{ at: Date.now(), kind, detail }, ...log].slice(0, 40));
}

export function isPaused(backoff: { until: number }, now = Date.now()): boolean {
  return backoff.until > now;
}

/**
 * Serializza le modifiche alla coda: `enqueue` (arrivo di nuovi post) e il
 * prelievo del batch leggono e riscrivono lo stesso item attraverso await.
 */
let lock: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.catch(() => undefined);
  return run;
}

export function enqueue(urns: string[], { front = false } = {}): Promise<void> {
  if (!urns.length) return Promise.resolve();
  return withLock(async () => {
    const queue = await queueItem.getValue();
    const rest = queue.filter((u) => !urns.includes(u));
    await queueItem.setValue(front ? [...urns, ...rest] : [...rest, ...urns]);
    await syncStatus();
  });
}

/** Preleva il prossimo batch e lo registra come "in volo", in modo atomico rispetto a enqueue. */
function takeBatch(size: number, now: number): Promise<string[]> {
  return withLock(async () => {
    const queue = await queueItem.getValue();
    const batch = queue.slice(0, size);
    if (!batch.length) return batch;
    await queueItem.setValue(queue.slice(batch.length));
    await inflightItem.setValue({ urns: batch, startedAt: now });
    await syncStatus();
    return batch;
  });
}

async function syncStatus(patch: Partial<RuntimeStatus> = {}) {
  const [queue, inflight, status] = await Promise.all([
    queueItem.getValue(),
    inflightItem.getValue(),
    statusItem.getValue(),
  ]);
  await statusItem.setValue({ ...status, queued: queue.length, analyzing: inflight?.urns.length ?? 0, ...patch });
}

let runningSince = 0;
/** Oltre questo tempo un flush "in corso" è considerato bloccato (es. promessa mai risolta). */
const STUCK_RUN_MS = 7 * 60_000;

/**
 * Elabora la coda un batch alla volta. Sicuro da chiamare spesso: un flag in
 * memoria evita esecuzioni parallele nello stesso worker, lo stato in storage
 * permette di riprendere dopo che il worker è stato terminato.
 */
export async function flush(now: () => number = Date.now): Promise<void> {
  if (runningSince && now() - runningSince < STUCK_RUN_MS) return;
  if (runningSince) await logEvent('recovered', t('diagnostics.queue.stuck', { minutes: STUCK_RUN_MS / 60_000 }));
  runningSince = now();
  const running = runningSince;
  try {
    while (await processOne(now)) {
      /* continua finché c'è lavoro */
    }
  } finally {
    if (runningSince === running) runningSince = 0;
  }
}

/**
 * Post in stato "pending" che non sono né in coda né in volo (persi per un
 * crash o una corsa): vengono rimessi in coda. Ritorna quanti ne ha recuperati.
 */
export async function reconcile(): Promise<number> {
  const [queue, inflight, records] = await Promise.all([queueItem.getValue(), inflightItem.getValue(), listPosts()]);
  const known = new Set([...queue, ...(inflight?.urns ?? [])]);
  const orphans = records.filter((r) => r.state === 'pending' && !known.has(r.urn)).map((r) => r.urn);
  if (orphans.length) {
    await enqueue(orphans);
    await logEvent('recovered', t('diagnostics.queue.orphans', { count: orphans.length }));
  }
  return orphans.length;
}

/** Sblocco manuale: azzera batch in volo e pausa, recupera gli orfani e riparte. */
export async function unblockQueue(): Promise<void> {
  const inflight = await inflightItem.getValue();
  await inflightItem.setValue(null);
  if (inflight?.urns.length) await enqueue(inflight.urns, { front: true });
  await backoffItem.setValue({ until: 0, attempt: 0 });
  runningSince = 0;
  await reconcile();
  await syncStatus({ lastError: null, retrying: false });
  await logEvent('unblock', t('diagnostics.queue.unblocked'));
}

async function processOne(now: () => number): Promise<boolean> {
  const inflight = await inflightItem.getValue();
  if (inflight) {
    if (now() - inflight.startedAt < STALE_INFLIGHT_MS) return false;
    // Batch rimasto a metà da un worker terminato: torna in testa alla coda.
    await inflightItem.setValue(null);
    await enqueue(inflight.urns, { front: true });
  }

  const backoff = await backoffItem.getValue();
  if (backoff.until > now()) return false;

  const settings = await settingsItem.getValue();
  let batchUrns = await takeBatch(Math.max(1, settings.batchSize), now());
  if (!batchUrns.length) {
    // Coda vuota: controlla che non ci siano post "pending" rimasti fuori.
    if (!(await reconcile())) return false;
    batchUrns = await takeBatch(Math.max(1, settings.batchSize), now());
    if (!batchUrns.length) return false;
  }

  const records = await Promise.all(batchUrns.map((u) => getPost(u)));
  const posts: RawPost[] = records.flatMap((r) => (r ? [r.post] : []));
  if (!posts.length) {
    // Record cancellati nel frattempo: niente da analizzare.
    await inflightItem.setValue(null);
    await syncStatus();
    return true;
  }

  // Timeline della sessione: un blocco per batch, con i suoi passaggi.
  const run = startRun('batch', String(posts.length));
  void addStep(run, { key: 'posts', status: 'ok', groups: [{ title: 'posts', items: posts.map((p) => ({ text: clip(p.text, 160), meta: p.authorName })) }] });
  try {
    const base = await getActiveProfile();
    // Le risposte usate o salvate dall'utente diventano esempi di stile per il modello.
    // Esempi per post dalla memoria personale (le risposte passate più simili, pesate per origine).
    // Con la RAG attiva la similarità è ibrida (semantica + lessicale), con ripiego automatico.
    await setPhase(batchUrns, settings.memory?.rag ? 'semantic' : 'memory');
    const tMem = now();
    const interactions = await listInteractions(base.id);
    const similarity = await ragSimilarity(exampleCandidates(interactions));
    // Ricerca semantica non disponibile (indice incompleto, errore): si torna agli esempi per parole.
    if (settings.memory?.rag && !similarity) await setPhase(batchUrns, 'memory');
    const found: { title: string; items: TraceItem[] }[] = [];
    const examples = await retrieveExamples(posts, base, interactions, {
      k: settings.examplesPerPost ?? 3,
      similarity,
      report: (post, picked) =>
        found.push({
          title: clip(queryText(post), 200),
          items: picked.map((p) => ({ text: clip(p.interaction.text, 200), meta: `${p.score.toFixed(3)} · ${p.interaction.origin ?? p.interaction.type}` })),
        }),
    });
    const usedExamples = [...examples.values()].reduce((a, l) => a + l.length, 0);
    void addStep(run, {
      key: similarity ? 'semantic' : 'memory',
      status: settings.memory?.rag && !similarity ? 'warn' : 'ok',
      ms: now() - tMem,
      summary: `${t('diagnostics.trace.examples', { count: usedExamples, total: interactions.length })}${settings.memory?.rag && !similarity ? ` · ${t('diagnostics.trace.fallback')}` : ''}`,
      groups: found,
    });
    // Regole di stile apprese dall'allenamento (nel prompt di sistema).
    const snapshot = await getSnapshot(base.id);
    const portrait = snapshot ? { summary: snapshot.data.summary, rules: snapshot.data.rules, avoid: snapshot.data.avoid } : undefined;
    const providerId = settings.activeProvider;
    const provider = createProvider(providerId, await getProviderConfig(providerId));
    // Immagini allegate solo se l'utente l'ha scelto e il provider le accetta; altrimenti bastano le descrizioni.
    const withImages = settings.images?.send && provider.supportsImages && posts.some((p) => p.images?.length);
    if (withImages) await setPhase(batchUrns, 'images');
    const attach = withImages ? await attachmentsFor(posts, Math.max(1, settings.images.perPost)) : null;
    if (attach) void addStep(run, { key: 'images', status: 'ok', summary: String(attach.images?.length ?? 0) });
    const profile = { ...base, memory: examples, styleRules: await styleRulesFor(base.id), portrait, attachments: attach?.counts, attachedImages: attach?.images };
    const t0 = now();
    await setPhase(batchUrns, 'model');
    await logEvent('batch', t('diagnostics.queue.batch', { count: posts.length, provider: providerId }));
    const { suggestions, model } = await provider.analyze(posts, profile);
    await logEvent('ok', t('diagnostics.queue.ok', { done: suggestions.length, total: posts.length, seconds: Math.round((now() - t0) / 1000), model }));
    const authorOf = new Map(posts.map((p) => [p.urn, p.authorName]));
    void addStep(run, {
      key: 'model',
      status: suggestions.length < posts.length ? 'warn' : 'ok',
      ms: now() - t0,
      summary: `${t('diagnostics.trace.suggestions', { count: suggestions.length, total: posts.length })} · ${model}`,
      groups: [
        {
          title: 'results',
          items: suggestions.map((s) => ({
            text: `${s.action}${s.reaction ? ` (${s.reaction})` : ''} · ${s.relevance} — ${clip(s.reason, 160)}`,
            meta: authorOf.get(s.postId) ?? '',
          })),
        },
      ],
    });
    const byUrn = new Map(suggestions.map((s) => [s.postId, s]));
    await setPhase(batchUrns, 'saving');
    await updatePosts(batchUrns, (rec) => {
      const suggestion = byUrn.get(rec.urn);
      return suggestion
        ? { state: 'analyzed', suggestion, model, profileId: profile.id, analyzedAt: now(), error: undefined, editedText: undefined }
        : { state: 'error', error: t('errors.noSuggestion') };
    });
    await backoffItem.setValue({ until: 0, attempt: 0 });
    await inflightItem.setValue(null);
    await setPhase([], null);
    await syncStatus({ lastError: null, retrying: false });
    void addStep(run, { key: 'saving', status: 'ok' });
    void endRun(run, suggestions.length < posts.length ? 'warn' : 'ok');
    return true;
  } catch (err) {
    await inflightItem.setValue(null);
    await setPhase([], null);
    const message = err instanceof Error ? err.message : String(err);
    void endRun(run, err instanceof RetryableError ? 'warn' : 'error', message);
    if (err instanceof ConfigError) {
      // I post restano in coda: si riparte quando l'utente sistema la configurazione.
      await logEvent('paused', message);
      await backoffItem.setValue({ until: PAUSED, attempt: 0 });
      await enqueue(batchUrns, { front: true });
      await syncStatus({ lastError: message, retrying: false });
    } else if (err instanceof RetryableError) {
      const attempt = backoff.attempt + 1;
      const delay = Math.min(err.retryAfterMs ?? 2 ** attempt * 5_000, MAX_BACKOFF_MS);
      await logEvent('retry', t('diagnostics.queue.retryLog', { message, seconds: Math.round(delay / 1000) }));
      await backoffItem.setValue({ until: now() + delay, attempt });
      await enqueue(batchUrns, { front: true });
      await syncStatus({ retrying: true, lastError: t('diagnostics.queue.retryStatus', { message, seconds: Math.round(delay / 1000) }) });
    } else {
      await logEvent('error', message);
      await updatePosts(batchUrns, () => ({ state: 'error', error: message }));
      await syncStatus({ lastError: message, retrying: false });
    }
    return false;
  }
}

/** Azzera il backoff e rimette in coda i post finiti in errore. */
export async function retryAll(): Promise<void> {
  await backoffItem.setValue({ until: 0, attempt: 0 });
  const errored = (await listPosts()).filter((r) => r.state === 'error').map((r) => r.urn);
  if (errored.length) {
    await updatePosts(errored, () => ({ state: 'pending', error: undefined }));
    await enqueue(errored);
  }
  await syncStatus({ lastError: null, retrying: false });
}

/** Azzera solo il backoff (es. dopo aver cambiato chiave o provider). */
export async function resetBackoff(): Promise<void> {
  await backoffItem.setValue({ until: 0, attempt: 0 });
}
