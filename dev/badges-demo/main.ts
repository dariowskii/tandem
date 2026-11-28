import '@/lib/i18n/all';
// Demo dei badge in pagina sul feed finto: npm run demo:badges
import { browserStub } from '../panel-preview/browser-stub';
import type { PostBadgeStatus } from '@/lib/messaging';

const statuses = new Map<string, PostBadgeStatus>();
(globalThis as unknown as { browser: unknown }).browser = {
  ...browserStub,
  runtime: {
    ...browserStub.runtime,
    sendMessage: async (m: { type: string; urns?: string[]; urn?: string; revert?: boolean }) => {
      ((window as unknown as { __msgs: unknown[] }).__msgs ??= []).push(m);
      if (m.type === 'posts:status') return (m.urns ?? []).flatMap((u) => (statuses.has(u) ? [statuses.get(u)!] : []));
      if (m.type === 'posts:analyze') for (const u of m.urns ?? []) statuses.set(u, { urn: u, state: 'pending', userState: 'open' });
      if (m.type === 'comment:advise') {
        await new Promise((r) => setTimeout(r, 1600));
        return {
          ok: true,
          advice: {
            action: 'reply',
            reaction: 'insightful',
            reason: 'Anna è una collega e fa una domanda concreta: rispondere apre una conversazione utile sotto un post visibile.',
            reply: 'Sì, Anna: circa 40 ore al mese in meno di riconciliazioni manuali. Il dato più interessante però è il calo degli errori, ti racconto volentieri come l’abbiamo misurato.',
            at: Date.now(),
          },
        };
      }
      if (m.type === 'ideas:generate') {
        // Abbastanza lungo per vedere l'animazione della mano che scrive.
        await new Promise((r) => setTimeout(r, 7000));
        return {
          ok: true,
          ideas: [
            { title: 'Idempotenza: la lezione che nessuno ti dice', angle: 'Il tema che commenti di più questa settimana.', text: 'Abbiamo perso due settimane per un consumer che processava lo stesso evento due volte.\n\nNon era un bug: era un’assunzione. Voi come lo gestite?', image: { description: 'Schema con producer, broker e due consumer, con un evento duplicato in rosso.', searchQuery: 'message queue diagram' }, basedOn: 'I tuoi commenti sulle architetture a eventi.' },
            { title: 'Flutter su dispositivi entry-level', angle: 'Controcorrente rispetto ai benchmark nel feed.', text: 'I benchmark di Impeller sono ottimi. Sui telefoni dei nostri utenti, meno. Misurate sui dispositivi dei vostri utenti.', image: { description: 'Tre smartphone economici su una scrivania.', searchQuery: 'budget smartphones' }, basedOn: 'Il post di Paolo Neri su Impeller.' },
          ],
        };
      }
      // Traduzione finta: in inglese, o ritorno all'originale.
      if (m.type === 'draft:translate') {
        const st = statuses.get(m.urn ?? '');
        await new Promise((r) => setTimeout(r, 600));
        if (m.revert) return { ok: true, text: (st as { original?: string } | undefined)?.original ?? st?.draft, language: '', same: false };
        if (st) (st as { original?: string }).original ??= st.draft ?? '';
        return { ok: true, text: 'Great result! How did you handle consumer idempotency during the migration? That is where we lost the most time.', language: 'inglese', same: false };
      }
      return undefined;
    },
  },
};

const [{ extractPost }, { BadgeManager }, { dbVersionItem, profilesItem, settingsItem, DEFAULT_SETTINGS }, { normalizeProfile }] = await Promise.all([
  import('@/entrypoints/linkedin.content/extract'),
  import('@/entrypoints/linkedin.content/badges/manager'),
  import('@/lib/settings'),
  import('@/lib/profiles'),
]);

localStorage.clear();
await settingsItem.setValue(DEFAULT_SETTINGS);
await profilesItem.setValue([
  { ...normalizeProfile({ id: 'default', name: 'Demo' }), relations: { ...normalizeProfile({}).relations, competitors: ['Acme Cloud'], targetRoles: ['CTO'] } },
]);

// Barra azioni finta, come quella di LinkedIn, per vedere la guida con la freccia.
for (const card of document.querySelectorAll('[role="listitem"][componentkey^="update-card-"]')) {
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:28px;padding:12px 4px 0;border-top:1px solid #8883;margin-top:12px';
  bar.innerHTML = '<button aria-label="Stato pulsante reazione: nessuna reazione">👍 Consiglia</button><button aria-label="Commenta">💬 Commenta</button><button aria-label="Diffondi il post">🔁 Diffondi</button><button aria-label="Invia">➤ Invia</button>';
  card.append(bar);
  // Il pulsante Consiglia finto cambia stato come quello vero.
  const like = bar.querySelector<HTMLButtonElement>('[aria-label^="Stato pulsante reazione"]')!;
  like.addEventListener('click', () => {
    const on = like.getAttribute('aria-label')!.includes('nessuna');
    like.setAttribute('aria-label', on ? 'Stato pulsante reazione: Consiglia' : 'Stato pulsante reazione: nessuna reazione');
  });
}

// Box commento finto sotto il primo post (contenteditable + pulsante Commenta interno).
const firstCard = document.querySelector('[role="listitem"][componentkey^="update-card-"]')!;
const composer = document.createElement('div');
composer.style.cssText = 'margin-top:12px;border:1px solid #8888;border-radius:24px;padding:12px 16px;display:flex;flex-direction:column;gap:8px';
composer.innerHTML = '<div contenteditable="true" role="textbox" aria-label="Testo del commento" style="min-height:22px;outline:none"></div><div style="display:flex;justify-content:flex-end"><button style="background:#0a66c2;color:#fff;border-radius:999px;padding:6px 14px">Commenta</button></div>';
firstCard.append(composer);

// Box «Crea post» finto (finestra di dialogo con editor e «Pubblica»), per le idee di post.
// Come su LinkedIn: <dialog> nativo aperto con showModal() (top layer, resto della pagina inerte).
const dialog = document.createElement('dialog');
dialog.style.cssText = 'width:min(640px,90vw);background:#fff;border:0;border-radius:12px;box-shadow:0 8px 30px #0004;padding:20px;flex-direction:column;gap:12px';
dialog.innerHTML = '<div contenteditable="true" role="textbox" aria-label="Testo del post" data-placeholder="Condividi la tua opinione…" style="min-height:160px;outline:none;font-size:18px"></div><div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid #ddd;padding-top:12px"><a href="#" aria-label="Programmati" style="width:48px;height:48px;display:grid;place-items:center;border-radius:50%;background:#eee;text-decoration:none">🕒</a><button style="height:48px;background:none;border:0;padding:0"><span style="display:inline-flex;align-items:center;height:40px;background:#0a66c2;color:#fff;border-radius:999px;padding:0 20px"><span>Pubblica</span></span></button></div>';
document.body.append(dialog);
(window as unknown as { openComposer: () => void }).openComposer = () => {
  dialog.style.display = 'flex';
  dialog.showModal();
};
if (location.hash === '#composer') (window as unknown as { openComposer: () => void }).openComposer();
const [{ ComposerIdeas }] = await Promise.all([import('@/entrypoints/linkedin.content/composer-ideas')]);
new ComposerIdeas().start();

const badges = new BadgeManager();
await badges.start();
const cards = [...document.querySelectorAll('[role="listitem"][componentkey^="update-card-"]')];
const posts = cards.flatMap((c) => {
  const p = extractPost(c, () => undefined);
  return p ? [[c, p] as const] : [];
});
const bump = async () => dbVersionItem.setValue((await dbVersionItem.getValue()) + 1);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Timeline: cattura → in coda → proposta.
const { CommentAdvisor } = await import('@/entrypoints/linkedin.content/comment-advisor');
const advisor = new CommentAdvisor();
await advisor.start();
for (const [card, post] of posts) {
  badges.attach(card, post);
  advisor.attach(card, post);
  await wait(400);
}
await wait(5000);
for (const [, post] of posts) statuses.set(post.urn, { urn: post.urn, state: 'pending', userState: 'open' });
await bump();
// Fasi del batch, come le pubblica la coda: in coda → semantica → immagini → modello → salvataggio.
const { pipelineItem } = await import('@/lib/pipeline');
const urns = posts.map(([, p]) => p.urn);
await wait(1500);
for (const [phase, ms] of [['semantic', 300], ['images', 200], ['model', 3500], ['saving', 100]] as const) {
  await pipelineItem.setValue({ urns, phase, at: Date.now() });
  await wait(ms);
}
const results: Partial<PostBadgeStatus>[] = [
  { action: 'repost', relevance: 84, reaction: 'like', reason: 'Dato utile per il vostro pubblico.', draft: 'Dati che confermano quello che vediamo ogni giorno con i clienti.', audience: 'lead', leadSignal: 'Sta automatizzando la contabilità: possibile interesse per integrazioni.' },
  { action: 'comment', relevance: 92, reaction: 'insightful', reason: 'Tema core e autore nel target.', draft: 'Bel risultato! Come avete gestito l’idempotenza dei consumer?', audience: 'lead', leadSignal: 'Ha appena migrato il backend: possibile bisogno di supporto.' },
  { action: 'skip', relevance: 12, reason: 'Competitor: meglio non amplificare.', audience: 'competitor' },
  { action: 'react', relevance: 64, reaction: 'celebrate', reason: 'Novità di un contatto.' },
];
await pipelineItem.setValue(null);
posts.forEach(([, post], i) =>
  statuses.set(
    post.urn,
    i === 1 ? { urn: post.urn, state: 'filtered', userState: 'open', reason: 'Post promosso' } : { urn: post.urn, state: 'analyzed', userState: 'open', ...results[i % results.length] },
  ),
);
await bump();

// ?health=broken: bubble che invita a riselezionare una card.
if (new URLSearchParams(location.search).get('health') === 'broken') {
  const { HealthBubble } = await import('@/entrypoints/linkedin.content/health-bubble');
  const { selectorHealthItem } = await import('@/lib/settings');
  const hb = new HealthBubble(() => {
    console.log('[demo] picker aperto');
    return true;
  });
  selectorHealthItem.watch((h) => hb.update(h));
  await selectorHealthItem.setValue({ state: 'broken', candidates: 3, extracted: 0, checkedAt: Date.now() });
}
