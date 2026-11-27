import { insertNewPosts, updatePosts, clearAll, clearMemory } from '@/lib/db';
import { secretsItem, settingsItem, statusItem, DEFAULT_SETTINGS, profilesItem, selectorHealthItem } from '@/lib/settings';
import type { RawPost } from '@/lib/types';
import { normalizeProfile } from '@/lib/profiles';
import type { Suggestion } from '@/lib/schema';
import { getPost, putSnapshot } from '@/lib/db';
import type { Interaction } from '@/lib/memory/types';
import { contextOf, putInteraction } from '@/lib/memory/store';
import { preferenceItem } from '@/lib/memory/preference';

type SeedSuggestion = Omit<Suggestion, 'postId' | 'postTopics' | 'postSentiment' | 'style'> & Partial<Pick<Suggestion, 'postTopics' | 'postSentiment' | 'style'>>;
const POSTS: [Partial<RawPost>, SeedSuggestion | null][] = [
  [
    { authorName: 'Giulia Verdi', authorHeadline: 'CTO @ Fintech · Speaker', postedAgo: '2h', text: 'Abbiamo migrato il backend .NET a un’architettura event-driven: tempi di risposta -40%, deploy indipendenti e un team molto più sereno. Le tre lezioni che porterei ovunque: 1) idempotenza dei consumer fin dal primo giorno 2) outbox pattern 3) osservabilità prima delle feature.' },
    { relevance: 92, action: 'comment', reaction: 'insightful', commentDraft: 'Bel risultato! Come avete gestito l’idempotenza dei consumer durante la migrazione? Noi abbiamo visto che è il punto dove si perde più tempo.', repostText: null, reason: 'Tema core (.NET, architetture), autrice decision maker nel target.', audience: 'lead', leadSignal: 'Ha appena migrato il backend: probabile bisogno di consolidare osservabilità e team.' },
  ],
  [
    { authorName: 'Marco Rossi', authorHeadline: 'Founder @ DataLab', postedAgo: '5h', context: 'Consigliato da Anna Neri', text: 'Report 2026 sullo stato dell’AI nelle PMI italiane: solo il 18% ha un progetto in produzione. Il gap non è tecnologico ma organizzativo.' },
    { relevance: 58, action: 'react', reaction: 'like', commentDraft: null, repostText: null, reason: 'Competitor diretto: meglio non amplificare.', audience: 'competitor', leadSignal: null },
  ],
  [
    { authorName: 'Laura Bianchi', authorHeadline: 'Head of Engineering @ Webion', postedAgo: '1g', text: 'Felice di annunciare che da oggi sono Head of Engineering in TeamSystem!' },
    { relevance: 64, action: 'react', reaction: 'celebrate', commentDraft: null, repostText: null, reason: 'Collega con un nuovo ruolo: celebra.', audience: 'colleague', leadSignal: null },
  ],
  [
    { authorName: 'Paolo Neri', authorHeadline: 'Flutter GDE', postedAgo: '3h', text: 'Impeller ora è il default anche su Android: i benchmark sulle nostre app mostrano frame time più stabili del 30%. Thread con i numeri 👇' },
    { relevance: 77, action: 'comment', reaction: 'insightful', commentDraft: 'Numeri interessanti! Avete notato differenze sui dispositivi entry-level?', repostText: null, reason: 'Flutter è uno dei vostri temi principali.', audience: 'peer', leadSignal: null },
  ],
  [
    { authorName: 'Sara Galli', authorHeadline: 'Product Designer', postedAgo: '6h', text: 'Cinque errori che vedo spesso negli onboarding delle app B2B.' },
    { relevance: 42, action: 'comment', reaction: 'like', commentDraft: 'Il punto 3 è sottovalutatissimo.', repostText: null, reason: 'Tangente al vostro core.', audience: 'other', leadSignal: null },
  ],
  [{ authorName: 'Acme Cloud', text: 'Scopri la nostra piattaforma cloud con il 30% di sconto per le PMI.', isPromoted: true }, null],
];

export async function seed(scenario: string) {
  localStorage.clear();
  await clearAll();
  await clearMemory();
  const base = { ...DEFAULT_SETTINGS };
  await settingsItem.setValue(base);
  if (scenario === 'setup') {
    await statusItem.setValue({ seen: 0, queued: 0, analyzing: 0, lastError: null });
    return;
  }
  await secretsItem.setValue({ anthropic: 'sk-ant-preview' });
  const profiles = await profilesItem.getValue();
  await profilesItem.setValue(
    profiles.map((p) => ({
      ...normalizeProfile(p),
      about: 'Software house .NET, Flutter e AI',
      topics: ['.NET', 'Flutter', 'AI'],
      relations: {
        ...normalizeProfile(p).relations,
        myCompany: ['Webion'],
        competitors: ['DataLab'],
        targetRoles: ['CTO', 'Head of IT'],
        targetIndustries: ['Fintech', 'Manifattura'],
      },
    })),
  );
  const now = Date.now();
  const posts = POSTS.map(([p], i) => ({
    urn: `urn:li:activity:${7000 + i}`,
    url: `https://www.linkedin.com/feed/update/urn:li:activity:${7000 + i}/`,
    hasRealUrn: true,
    isPromoted: false,
    capturedAt: now - i * 60_000,
    authorName: '',
    text: '',
    ...p,
  })) as RawPost[];
  await insertNewPosts(posts);
  for (const [i, [, s]] of POSTS.entries()) {
    const urn = posts[i]!.urn;
    await updatePosts([urn], () => (s ? { state: 'analyzed', suggestion: { postTopics: [], postSentiment: null, style: null, ...s, postId: urn }, analyzedAt: now } : { state: 'filtered', error: 'Post promosso' }));
  }
  // Post raccolti e non ancora analizzati (modalità manuale).
  const collected: RawPost[] = [
    ['Federico Leone', 'Ricopro una nuova posizione lavorativa: AI Engineer presso TeamSystem! Grazie a tutti per il supporto in questi anni.', 'Consigliato da Fabio Angeloni'],
    ['Renato Eportentosi', 'Si dice che la governance rallenti l’AI. Al Forward by Datapizza il caso Allianz Italia ha mostrato il contrario: è stata la certificazione delle risposte a portare l’agente in produzione.', undefined],
    ['Fabrizio Lallo', 'Se quest’anno riceverete un bel panettone artigianale come premio aziendale non vi lamentate eh, perché costano e non poco!', undefined],
    ['Leonardo Dri', 'E se Elon Musk avesse avuto solo fortuna? Al netto del fatto che molti tendano a divinizzarlo, vale la pena ricordare che il caso conta più di quanto pensiamo.', 'Marcello Peano ha aggiunto un commento'],
  ].map(([authorName, text, context], i) => ({
    authorHeadline: ['Founder @ DataLab', 'Recruiter', 'CTO @ Fintech Spa', 'AI Engineer @ Webion'][i],
    urn: `urn:li:activity:${8000 + i}`,
    url: `https://www.linkedin.com/feed/update/urn:li:activity:${8000 + i}/`,
    hasRealUrn: true,
    isPromoted: false,
    capturedAt: now + i * 1000,
    authorName: authorName!,
    postedAgo: `${i + 1}h`,
    text: text!,
    context,
  }));
  if (scenario !== 'auto') await insertNewPosts(collected, 'collected');
  if (scenario === 'auto') await settingsItem.setValue({ ...base, analysisMode: 'auto' });

  await statusItem.setValue({
    seen: 32,
    queued: scenario === 'analyzing' ? 4 : 0,
    analyzing: scenario === 'analyzing' ? 6 : 0,
    lastError: scenario === 'error' ? 'Rate limit Anthropic. Nuovo tentativo tra 40 s' : null,
    retrying: scenario === 'error',
  });
  if (scenario === 'broken') await selectorHealthItem.setValue({ state: 'broken', candidates: 6, extracted: 0, checkedAt: now });

  if (scenario === 'allena') await seedTraining(now);
  if (scenario === 'tu') await seedProfile(now, true);
  if (scenario === 'tu' || scenario === 'passati') await seedPast(now);
  if (scenario === 'tu' || scenario === 'idee') await seedIdeas(now);
  if (scenario === 'tu-locale') await seedProfile(now, false);
}

/** Otto settimane di interazioni finte (reazioni, commenti, valutazioni) e, a richiesta, una sintesi AI. */
async function seedProfile(now: number, withSynthesis: boolean) {
  const profile = normalizeProfile((await profilesItem.getValue())[0]!);
  const day = 86_400_000;
  const topics = [['.NET', 'Architetture'], ['AI', 'Agenti'], ['Flutter'], ['AI', 'Governance'], ['Leadership', 'Team'], ['Fintech']];
  const relations = ['lead', 'colleague', 'other', 'other', 'lead', 'competitor', 'watch'] as const;
  const reactions = ['like', 'like', 'like', 'insightful', 'insightful', 'celebrate', 'celebrate', 'support', 'funny', 'love'] as const;
  const comments = [
    'Come avete gestito la migrazione dei dati storici? È sempre lì che si nascondono le sorprese.',
    'Ottimo spunto. Noi abbiamo visto lo stesso con gli agenti: senza valutazioni automatiche non si va in produzione.',
    'Concordo sul punto 2, ma aggiungerei l’osservabilità fin dal primo sprint.',
    'Bel traguardo! Quali metriche guardate per capire se il team è davvero più sereno?',
    'Su Flutter abbiamo avuto risultati simili, ma i dispositivi entry-level restano il vero banco di prova.',
    'Interessante: la governance come acceleratore e non come freno è un cambio di prospettiva che serve.',
  ];
  const list: Interaction[] = [];
  for (let i = 0; i < 64; i++) {
    const at = now - Math.floor((i * 56 * day) / 64) - (i % 3) * 3_600_000;
    const recent = i < 24;
    const t = recent && i % 4 === 0 ? topics[1]! : topics[i % topics.length]!;
    const context = { author: `Autore ${i}`, relation: relations[i % relations.length]!, topics: t, sentiment: [0.7, 0.4, 0.2, -0.3, 0.8][i % 5], excerpt: 'Post di esempio' };
    const base = { id: `seed-${i}`, urn: `urn:li:activity:${9000 + i}`, profileId: profile.id, at, updatedAt: at, usedCount: 0, context };
    if (i % 3 !== 0) list.push({ ...base, type: 'reaction', reaction: reactions[i % reactions.length]! });
    else if (i % 6 === 0) list.push({ ...base, type: 'comment', text: comments[(i / 6) % comments.length]!, origin: i < 30 ? 'ai_used' : i % 12 === 0 ? 'ai_used' : 'ai_edited', style: i % 12 === 0 ? 'question' : 'insight', action: 'comment' });
    else list.push({ ...base, type: 'rating', text: comments[i % comments.length]!, origin: 'ai_used', rating: { liked: i < 30 || i % 9 === 0, stars: 4 }, style: 'question', action: 'comment' });
  }
  for (const i of list) await putInteraction(i);
  await preferenceItem.setValue({
    [profile.id]: { bias: 0.1, weights: { question: 0.9, style_praise: -0.7, 'lead:question': 0.5 }, samples: 18, likes: 11, updatedAt: now },
  });
  if (withSynthesis)
    await putSnapshot({
      profileId: profile.id,
      at: now - 2 * day,
      basedOn: list.length - 6,
      data: {
        headline: 'Il tecnico curioso che fa domande concrete',
        summary: 'Ti fermi sui post di architettura, AI e Flutter, soprattutto quando li scrivono lead e colleghi. Rispondi con una domanda precisa o un dettaglio tecnico vissuto, mai con complimenti di rito.',
        toneAxes: { technical: 0.82, curious: 0.74, ironic: 0.18, empathetic: 0.45, concise: 0.62 },
        rules: ['Parti da un dettaglio concreto del post', 'Porta un’esperienza diretta del tuo team'],
        avoid: ['Complimenti generici', 'Hashtag ed emoji'],
      },
    });
}

/** Varianti, qualche valutazione dei giorni scorsi (per la serie) e un modello con regole. */
async function seedTraining(now: number) {
  const profile = normalizeProfile((await profilesItem.getValue())[0]!);
  const variants: Record<string, { text: string; style: 'question' | 'insight' | 'praise' | 'story' | 'humor' | 'support' }[]> = {
    'urn:li:activity:7000': [
      { text: 'L’outbox pattern ci ha salvato più di una volta. Avete valutato anche CDC con Debezium al posto del polling?', style: 'insight' },
      { text: 'Complimenti al team, risultato notevole!', style: 'praise' },
      { text: 'Ci siamo passati l’anno scorso: il primo mese l’idempotenza ci ha fatto penare, poi è diventata una regola di code review.', style: 'story' },
    ],
    'urn:li:activity:7003': [
      { text: 'Avete misurato anche il consumo di batteria? Su Impeller abbiamo visto risultati altalenanti.', style: 'question' },
      { text: 'Finalmente! Era ora 😄', style: 'humor' },
    ],
  };
  await updatePosts(Object.keys(variants), (rec) => ({ variants: variants[rec.urn] }));
  const day = 86_400_000;
  const rec = (await getPost('urn:li:activity:7004'))!;
  for (const [i, ago] of [1, 1, 2, 2, 3].entries()) {
    await putInteraction({
      id: `seed-rating-${i}`,
      urn: rec.urn,
      profileId: profile.id,
      type: 'rating',
      at: now - ago * day,
      updatedAt: now - ago * day,
      usedCount: 0,
      context: contextOf(rec, profile),
      text: `Risposta valutata ${i}`,
      origin: 'ai_used',
      rating: { liked: i % 2 === 0, stars: i % 2 === 0 ? 4 : undefined },
      action: 'comment',
    });
  }
  await preferenceItem.setValue({
    [profile.id]: { bias: 0.1, weights: { question: 0.9, style_praise: -0.7, emoji: -0.4 }, samples: 9, likes: 5, updatedAt: now },
  });
}

/** Commenti passati trovati nella pagina attività, da confermare. */
async function seedPast(now: number) {
  const { pastCommentsItem } = await import('@/lib/past-comments');
  const items = [
    ['Giulia Verdi', 'Abbiamo migrato il backend a eventi: tre lezioni che porterei ovunque.', 'Come avete gestito l’idempotenza dei consumer? Noi ci abbiamo perso settimane.'],
    ['Paolo Neri', 'Impeller ora è il default anche su Android.', 'Finalmente! Sui dispositivi entry-level la differenza si sente davvero.'],
    ['Sara Galli', 'Cinque errori negli onboarding B2B.', 'Il punto 3 lo vedo ovunque: troppi campi al primo accesso.'],
    ['Marco Rossi', 'Report sull’AI nelle PMI italiane.', 'Il gap organizzativo è il vero tema, la tecnologia c’è già.'],
  ];
  await pastCommentsItem.setValue(
    Object.fromEntries(
      items.map(([author, text, comment], i) => {
        const commentUrn = `urn:li:comment:(activity:90${i},91${i})`;
        const post = { urn: `urn:li:activity:90${i}`, url: '', hasRealUrn: true, authorName: author!, text: text!, isPromoted: false, capturedAt: now };
        return [commentUrn, { commentUrn, postUrn: post.urn, text: comment!, post, source: 'activity' as const, foundAt: now - i * 1000, status: 'new' as const }];
      }),
    ),
  );
}

const FAKE_IDEAS = [
  {
    title: 'Idempotenza: la lezione che nessuno ti dice',
    angle: 'Hai commentato tre post sulle migrazioni a eventi questa settimana: è il tuo tema.',
    text: 'Abbiamo perso due settimane per un consumer che processava lo stesso evento due volte.\n\nNon era un bug di codice: era un’assunzione. Pensavamo che il broker garantisse “exactly once”. Non lo fa quasi nessuno.\n\nCosa facciamo oggi:\n1) chiave di idempotenza in ogni messaggio\n2) outbox pattern dal primo giorno\n3) [numero] test di replay prima di ogni rilascio\n\nVoi come lo gestite?',
    image: { description: 'Uno schema semplice con producer, broker e due consumer, con un evento duplicato evidenziato in rosso.', searchQuery: 'message queue diagram' },
    basedOn: 'I tuoi commenti ai post di Giulia Verdi e Paolo Neri sulle architetture a eventi.',
  },
  {
    title: 'Flutter su dispositivi entry-level',
    angle: 'Un punto di vista controcorrente sui benchmark che hai visto nel feed.',
    text: 'I benchmark di Impeller sono ottimi. Sui telefoni dei nostri utenti, meno.\n\nAbbiamo testato su [modello] da 150 €: frame time più stabile, ma tempi di avvio peggiori del [x]%.\n\nMorale: misurate sui dispositivi dei vostri utenti, non sul vostro.',
    image: { description: 'Foto di tre smartphone economici affiancati su una scrivania, uno con un grafico delle prestazioni.', searchQuery: 'budget smartphones desk' },
    basedOn: 'Il post di Paolo Neri su Impeller che hai trovato rilevante (77).',
  },
];

async function seedIdeas(now: number) {
  const { postIdeasItem } = await import('@/lib/post-ideas-store');
  await postIdeasItem.setValue({ at: now, hint: '', ideas: FAKE_IDEAS });
}
