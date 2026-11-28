import '@/lib/i18n/all';
import { getPost, getSnapshot, insertNewPosts, purgeCollected, updatePosts, type PostRecord } from '@/lib/db';
import { mergePast, pastCommentsItem, type PastComment } from '@/lib/past-comments';
import { normalize } from '@/lib/text';
import { initI18n } from '@/lib/i18n/setup';
import { languageName, translateDraft } from '@/lib/translate';
import { generatePostIdeas } from '@/lib/post-ideas';
import { updatePersona } from '@/lib/persona';
import { prefilter } from '@/lib/filters';
import type { BackgroundMessage, PostBadgeStatus } from '@/lib/messaging';
import { backoffItem, enqueue, flush, isPaused, logEvent, pipelineItem, reconcile, resetBackoff, retryAll, unblockQueue } from '@/lib/queue';
import { getActiveProfile, getProviderConfig, profilesItem, secretsItem, selectorHealthItem, settingsItem, statusItem } from '@/lib/settings';
import { listInteractions, migrateLegacyAnswers, putInteraction, recordReaction, recordText, removeReaction, setOutcome } from '@/lib/memory/store';
import { compareReplies, correctReply, generateVariants, rateReply, setRejectReasons } from '@/lib/memory/training';
import { synthesizeProfile } from '@/lib/memory/synthesis';
import { indexAll } from '@/lib/memory/rag';
import { reportProgress } from '@/lib/memory/embedders';
import { t } from '@/lib/i18n';
import { personKey } from '@/lib/relationships';
import { trackPanels } from '@/lib/panel-presence';
import { fullText } from '@/lib/types';
import { addStep, clip, endRun, startRun, traceCapture, traceEvent, type TraceKind, type TraceStep } from '@/lib/trace';
import { installLocalOriginRule } from '@/lib/local-origin';
import { listOllamaModels } from '@/lib/ollama';
import { generateCv } from '@/lib/cv';
import { adviceDraftsFor, adviseComment, commentAdviceItem } from '@/lib/comment-advice';
import { buildInsights, type ProfileInsights } from '@/lib/insights';
import { normalizeProfile } from '@/lib/profiles';

const FLUSH_ALARM = 'tandem-flush';
/** Pulizia dei raccolti mai analizzati, ogni 30 minuti. */
const CLEANUP_ALARM = 'tandem-cleanup';

export default defineBackground(() => {
  // Lingua dei messaggi generati qui (errori, diagnostica, notifiche).
  void initI18n();
  trackPanels();
  // Ollama in locale senza OLLAMA_ORIGINS: vedi lib/local-origin.ts.
  void installLocalOriginRule();
  // Il click sull'icona apre il pannello: side panel su Chromium, sidebar su Firefox.
  if (import.meta.env.FIREFOX) {
    browser.action.onClicked.addListener(() => {
      void (browser as unknown as { sidebarAction: { toggle(): Promise<void> } }).sidebarAction.toggle();
    });
  } else {
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }

  // Timer persistente: un setTimeout morirebbe con il worker.
  void browser.alarms.create(FLUSH_ALARM, { periodInMinutes: 0.5 });
  // Timer del vecchio nome (Interactor): non serve più.
  void browser.alarms.clear('interactor-flush');
  void browser.alarms.create(CLEANUP_ALARM, { periodInMinutes: 30 });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === FLUSH_ALARM) void flush();
    if (alarm.name === CLEANUP_ALARM) {
      void cleanupCollected();
      // La persona si aggiorna da sola al massimo una volta al giorno (se l'utente lo permette).
      void autoPersona();
    }
  });
  void cleanupCollected();
  // Pagina non più riconosciuta: «!» ambra sull'icona dell'estensione finché non si ricalibra.
  const paintHealth = (state?: string) => {
    void browser.action.setBadgeText({ text: state === 'broken' ? '!' : '' });
    if (state === 'broken') void browser.action.setBadgeBackgroundColor({ color: '#915907' });
    void browser.action.setTitle({ title: state === 'broken' ? t('diagnostics.health.badgeTitle') : 'Tandem' });
  };
  void selectorHealthItem.getValue().then((h) => paintHealth(h.state));
  selectorHealthItem.watch((h) => paintHealth(h?.state));
  // Con un nuovo limite più stretto la pulizia parte subito, senza aspettare il timer.
  settingsItem.watch((next, prev) => {
    if (next?.collectedTtlHours !== prev?.collectedTtlHours) void cleanupCollected();
  });

  browser.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    // Accetta messaggi solo dalla nostra estensione.
    if (sender.id !== browser.runtime.id) return;
    const msg = raw as BackgroundMessage;
    // Unico messaggio con risposta: lo stato dei post per i badge in pagina.
    // sendResponse + return true: funziona su ogni versione di Chrome e Firefox.
    if (msg.type === 'posts:status') {
      void badgeStatuses(msg.urns).then(sendResponse, () => sendResponse([]));
      return true;
    }
    if (msg.type === 'train:variants') {
      void generateVariants(msg.limit ?? 10).then(
        (count) => sendResponse({ ok: true, count }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'persona:update') {
      void traced('persona', 'update', () => updatePersona({ force: msg.force }), (r) => (r.changed ? r.summary || 'changed' : 'unchanged')).then(
        (r) => sendResponse({ ok: true, ...r }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'ideas:generate') {
      void traced('ideas', msg.hint?.trim() || 'ideas', () => generatePostIdeas({ hint: msg.hint }), (ideas) => ideas.map((i) => i.title).join(' · ')).then(
        (ideas) => sendResponse({ ok: true, ideas }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'past:found') {
      void onPastFound(msg.items).then((added) => sendResponse({ added }), () => sendResponse({ added: 0 }));
      return true;
    }
    if (msg.type === 'draft:translate') {
      void traced('translate', msg.revert ? 'revert' : 'translate', () => translateDraft(msg.urn, { revert: msg.revert }), (r) => r.language).then(
        (r) => sendResponse({ ok: true, ...r }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'comment:advise') {
      void traced(
        'comment',
        msg.comment.authorName,
        () => adviseComment(msg.post, msg.comment),
        (a) => `${a.action}${a.reaction ? ` (${a.reaction})` : ''} — ${a.reason}`,
        [{ title: clip(msg.comment.text, 200), items: [{ text: clip(msg.post.text, 160), meta: msg.post.authorName }] }],
        (a) => (a.reply ? [{ title: 'reply', items: [{ text: a.reply }] }] : []),
      ).then(
        (advice) => sendResponse({ ok: true, advice }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'cv:generate') {
      void traced('cv', 'cv', () => generateCv(), (d) => `${d.cv.theme.layout} · ${d.cv.sections.length}`).then(
        (draft) => sendResponse({ ok: true, draft }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'cv:open') {
      void browser.tabs.create({ url: browser.runtime.getURL('/cv.html') });
      return;
    }
        if (msg.type === 'ollama:models') {
      void (async () => {
        const base = msg.baseUrl || (await getProviderConfig('custom')).baseUrl || 'http://localhost:11434/v1';
        return listOllamaModels(base);
      })().then(
        (models) => sendResponse({ ok: true, models }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    if (msg.type === 'insights:get') {
      void profileInsights().then(sendResponse, () => sendResponse(null));
      return true;
    }
    if (msg.type === 'profile:synthesize') {
      void traced('synthesis', 'synthesis', () => synthesizeProfile({ force: msg.force }), (snap) => (snap ? snap.data.headline : 'skipped')).then(
        (snapshot) => sendResponse({ ok: true, updated: !!snapshot }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
      return true;
    }
    switch (msg.type) {
      case 'posts:captured':
        void onPostsCaptured(msg.posts);
        break;
      case 'post:seen':
        void statusItem.getValue().then((s) => statusItem.setValue({ ...s, seen: s.seen + msg.count }));
        break;
      case 'post:regenerate':
        void updatePosts([msg.urn], () => ({ state: 'pending', error: undefined }))
          .then(() => enqueue([msg.urn], { front: true }))
          .then(() => flush());
        break;
      case 'posts:analyze':
        void analyzeNow(msg.urns);
        break;
      case 'posts:done':
        void updatePosts(msg.urns, () => ({ userState: 'done' }));
        break;
      case 'answer:used':
      case 'answer:save':
        void saveAnswer(msg.urn, msg.text, msg.type === 'answer:save', msg.type === 'answer:used' ? (msg.via ?? 'panel') : 'panel', msg.type === 'answer:used' ? msg.commentUrn : undefined).then(afterInteraction);
        break;
      case 'interaction:reaction':
        void onReaction(msg.urn, msg.reaction).then(afterInteraction);
        break;
      case 'train:correct':
        void correctReply(msg).then(afterInteraction);
        break;
      case 'train:compare':
        void compareReplies(msg).then(afterInteraction);
        break;
      case 'train:reasons':
        void setRejectReasons(msg);
        break;
      case 'train:rate':
        void rateReply(msg).then(afterInteraction);
        break;
      case 'past:save':
        void savePast(msg.commentUrns).then(afterInteraction);
        break;
      case 'past:ignore':
        void withPastLock(async () => {
          const all = await pastCommentsItem.getValue();
          for (const u of msg.commentUrns) if (all[u]) all[u] = { ...all[u]!, status: 'ignored' };
          await pastCommentsItem.setValue(all);
        });
        break;
      case 'person:tag':
        void tagPerson(msg.url, msg.name, msg.kind);
        break;
      case 'memory:reindex':
        void indexAll();
        break;
      case 'embedder:progress':
        void reportProgress(msg.model, msg.loaded, msg.total);
        break;
      case 'interaction:outcome':
        void getActiveProfile().then((p) => setOutcome(p.id, msg.id, msg.outcome)).then(afterInteraction);
        break;
      case 'interaction:unreact':
        void getActiveProfile().then((p) => removeReaction(msg.urn, p.id));
        break;
      case 'posts:discard':
        void updatePosts(msg.urns, () => ({ userState: 'dismissed' }));
        break;
      case 'queue:retry':
        void retryAll()
          .then(() => reconcile())
          .then(() => flush());
        break;
      case 'queue:unblock':
        void unblockQueue().then(() => flush());
        break;
    }
  });

  // Cambio di chiave, provider o modello: la coda in pausa riparte.
  const restart = () => void resetBackoff().then(() => flush());
  secretsItem.watch(restart);
  settingsItem.watch((next, prev) => {
    if (!prev || next.activeProvider !== prev.activeProvider || JSON.stringify(next.providers) !== JSON.stringify(prev.providers)) restart();
  });

  // All'avvio del worker: migra la vecchia libreria e recupera i post "pending" rimasti fuori dalla coda.
  void migrateLegacyAnswers().catch(() => 0);
  // Memoria semantica: completa l'indice all'avvio e quando cambiano modello o backend.
  void indexAll();
  settingsItem.watch((next, prev) => {
    const a = next?.memory;
    const b = prev?.memory;
    if (a?.rag && (!b?.rag || a.backend !== b.backend || a.transformersModel !== b.transformersModel || a.ollamaModel !== b.ollamaModel)) void indexAll();
  });
  void reconcile().then(() => flush());
});

async function onReaction(urn: string, reaction: import('@/lib/schema').Reaction): Promise<void> {
  const rec = await getPost(urn);
  if (!rec) return;
  await recordReaction(rec, reaction, await getActiveProfile());
  void traceEvent('interaction', 'reaction', [{ key: 'saved', status: 'ok', summary: reaction, groups: [{ title: rec.post.authorName, items: [{ text: clip(fullText(rec.post), 160) }] }] }]);
  // Se l'AI aveva proposto proprio una reazione, il post è fatto.
  if (rec.suggestion?.action === 'react' && rec.userState === 'open') await updatePosts([urn], () => ({ userState: 'done' }));
}

/** Aggiornamento automatico della persona: le condizioni (permesso, giorno, novità) le controlla updatePersona. */
async function autoPersona(): Promise<void> {
  await updatePersona().catch((err: unknown) => logEvent('error', t('diagnostics.persona.failed', { error: err instanceof Error ? err.message : String(err) })));
}

/** Elimina i post raccolti e mai analizzati più vecchi del limite impostato (0 = mai). */
async function cleanupCollected(): Promise<void> {
  const { collectedTtlHours } = await settingsItem.getValue();
  const removed = await purgeCollected((collectedTtlHours ?? 24) * 3_600_000);
  if (removed) await logEvent('ok', t('diagnostics.cleanup.done', { count: removed, hours: collectedTtlHours }));
}

/**
 * Nuovi commenti passati trovati in pagina: candidati da confermare, senza
 * duplicati (stesso URN di commento) e senza ciò che è già in memoria (stesso testo).
 */
async function onPastFound(items: Omit<PastComment, 'status' | 'foundAt'>[]): Promise<number> {
  return withPastLock(async () => {
    const profile = await getActiveProfile();
    const known = new Set((await listInteractions(profile.id, ['comment', 'repost'])).map((i) => normalize(i.text ?? '')));
    const current = await pastCommentsItem.getValue();
    const { next } = mergePast(current, items);
    let fresh = 0;
    for (const f of items) {
      if (current[f.commentUrn] || next[f.commentUrn]?.status !== 'new') continue;
      if (known.has(normalize(f.text))) next[f.commentUrn] = { ...next[f.commentUrn]!, status: 'saved' };
      else fresh++;
    }
    await pastCommentsItem.setValue(next);
    return fresh;
  });
}

/** Salva in memoria i commenti passati confermati, ciascuno con il contesto del suo post. */
async function savePast(commentUrns: string[]): Promise<void> {
  await withPastLock(async () => {
    const all = await pastCommentsItem.getValue();
    const profile = await getActiveProfile();
    for (const urn of commentUrns) {
      const p = all[urn];
      if (!p || p.status === 'saved') continue;
      const rec: PostRecord = (await getPost(p.postUrn)) ?? { urn: p.postUrn, post: p.post, state: 'collected', userState: 'open' };
      const saved = await recordText({ rec, text: p.text, profile, curated: false, via: 'linkedin' });
      if (saved && !saved.commentUrn) await putInteraction({ ...saved, commentUrn: urn });
      all[urn] = { ...p, status: 'saved' };
    }
    await pastCommentsItem.setValue(all);
  });
}

/** Le scritture sui candidati arrivano a raffica dalla pagina attività: una alla volta. */
let pastChain: Promise<unknown> = Promise.resolve();
function withPastLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = pastChain.then(fn, fn);
  pastChain = run.catch(() => undefined);
  return run;
}

/**
 * Dopo ogni interazione: completa l'indice semantico (se attivo) e, se l'utente
 * l'ha scelto, aggiorna la sintesi del profilo (al massimo una volta al giorno).
 */
async function afterInteraction(): Promise<void> {
  await indexAll();
  await autoPersona();
  const settings = await settingsItem.getValue();
  if (settings.memory?.autoSynthesis) await synthesizeProfile().catch((err: unknown) => logEvent('error', t('diagnostics.background.synthesisFailed', { message: err instanceof Error ? err.message : String(err) })));
}

async function saveAnswer(urn: string, text: string, curated: boolean, via: 'panel' | 'linkedin', commentUrn?: string): Promise<void> {
  const rec = await getPost(urn);
  if (!rec) return;
  // Risposte suggerite da Tandem ai commenti di questo post: se il testo pubblicato viene da lì, è un commento derivato dall'AI.
  const extraDrafts = via === 'linkedin' ? adviceDraftsFor(urn, commentUrn, await commentAdviceItem.getValue()) : [];
  const saved = await recordText({ rec, text, profile: await getActiveProfile(), curated, via, extraDrafts });
  if (saved) void traceEvent('interaction', saved.type, [{ key: 'saved', status: 'ok', summary: `${saved.origin ?? ''} · ${via}`, groups: [{ title: clip(fullText(rec.post), 160), items: [{ text: clip(text, 240), meta: rec.post.authorName }] }] }]);
}

async function badgeStatuses(urns: string[]): Promise<PostBadgeStatus[]> {
  const [records, backoff, status, pipeline] = await Promise.all([
    Promise.all(urns.slice(0, 200).map((u) => getPost(u))),
    backoffItem.getValue(),
    statusItem.getValue(),
    pipelineItem.getValue(),
  ]);
  const paused = isPaused(backoff);
  return records.flatMap((r) => {
    if (!r) return [];
    const s = r.suggestion;
    return [
      {
        urn: r.urn,
        state: r.state,
        userState: r.userState,
        action: s?.action,
        reaction: s?.reaction,
        relevance: s?.relevance,
        reason: s?.reason ?? r.error,
        draft: r.editedText ?? s?.commentDraft ?? s?.repostText ?? null,
        phase: r.state === 'pending' && pipeline?.urns.includes(r.urn) ? pipeline.phase : null,
        translatedTo: r.translation && r.editedText === r.translation.text ? languageName(r.translation.lang) : null,
        audience: s?.audience,
        leadSignal: s?.leadSignal,
        paused: r.state === 'pending' && paused,
        pauseReason: r.state === 'pending' && paused ? status.lastError : null,
      },
    ];
  });
}

/** Analisi richiesta dall'utente: i post raccolti passano in coda. */
async function analyzeNow(urns: string[]): Promise<void> {
  if (!urns.length) return;
  await updatePosts(urns, () => ({ state: 'pending', error: undefined, userState: 'open' }));
  await enqueue(urns);
  await resetBackoff();
  void flush();
}

async function onPostsCaptured(posts: import('@/lib/types').RawPost[]): Promise<void> {
  const { filters, analysisMode } = await settingsItem.getValue();
  const fresh = await insertNewPosts(posts, analysisMode === 'auto' ? 'pending' : 'collected');
  if (!fresh.length) return;
  const toAnalyze: string[] = [];
  const filtered: Record<string, string> = {};
  for (const post of fresh) {
    const reason = prefilter(post, filters);
    if (reason) filtered[post.urn] = reason;
    else toAnalyze.push(post.urn);
  }
  if (Object.keys(filtered).length) {
    await updatePosts(Object.keys(filtered), (rec) => ({ state: 'filtered', error: filtered[rec.urn] }));
  }
  void traceCapture(
    fresh.filter((p) => !filtered[p.urn]).map((p) => ({ authorName: p.authorName, text: fullText(p) })),
    fresh.filter((p) => filtered[p.urn]).map((p) => ({ author: p.authorName, reason: filtered[p.urn]! })),
  );
  // In modalità manuale i post restano "raccolti" finché l'utente non sceglie di analizzarli.
  if (analysisMode !== 'auto') return;
  await enqueue(toAnalyze);
  void flush();
}

/** Etichetta a mano una persona nel profilo attivo (null = torna alle regole). I post già analizzati non vengono rifatti. */
async function tagPerson(url: string, name: string, kind: import('@/lib/relationships').PersonKind | null): Promise<void> {
  const key = personKey(url);
  if (!key) return;
  const active = await getActiveProfile();
  const profiles = await profilesItem.getValue();
  await profilesItem.setValue(
    profiles.map((raw) => {
      if (raw.id !== active.id) return raw;
      const p = normalizeProfile(raw);
      const people = { ...p.relations.people };
      if (kind) people[key] = { name: name.slice(0, 120), kind, at: Date.now() };
      else delete people[key];
      return { ...p, relations: { ...p.relations, people } };
    }),
  );
}

/** Dati per la sezione sul proprio profilo LinkedIn: solo letture locali, nessuna chiamata al modello. */
async function profileInsights(): Promise<ProfileInsights> {
  const profile = await getActiveProfile();
  const [list, snapshot] = await Promise.all([listInteractions(profile.id), getSnapshot(profile.id)]);
  return buildInsights(profile, list, snapshot);
}

/**
 * Azione su richiesta nella timeline della sessione: inizio, esito (con un
 * riepilogo e dettagli facoltativi) o errore. Il risultato passa invariato.
 */
async function traced<T>(
  kind: TraceKind,
  title: string,
  fn: () => Promise<T>,
  summarize: (r: T) => string,
  input: TraceStep['groups'] = [],
  details: (r: T) => NonNullable<TraceStep['groups']> = () => [],
): Promise<T> {
  const run = startRun(kind, title);
  const t0 = Date.now();
  if (input.length) void addStep(run, { key: 'input', status: 'ok', groups: input });
  try {
    const r = await fn();
    void addStep(run, { key: 'result', status: 'ok', ms: Date.now() - t0, summary: clip(summarize(r), 240), groups: details(r) });
    void endRun(run, 'ok');
    return r;
  } catch (err) {
    void endRun(run, 'error', err instanceof Error ? err.message : String(err));
    throw err;
  }
}
