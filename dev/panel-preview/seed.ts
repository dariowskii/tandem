import { insertNewPosts, updatePosts, clearAll } from '@/lib/db';
import { secretsItem, settingsItem, statusItem, DEFAULT_SETTINGS, profilesItem, selectorHealthItem } from '@/lib/settings';
import type { RawPost } from '@/lib/types';
import { normalizeProfile } from '@/lib/profiles';
import type { Suggestion } from '@/lib/schema';
import { getPost } from '@/lib/db';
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
  });
  if (scenario === 'broken') await selectorHealthItem.setValue({ state: 'broken', candidates: 6, extracted: 0, checkedAt: now });

  if (scenario === 'allena') await seedTraining(now);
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
