import '@/lib/i18n/all';
// Demo della sezione Tandem sul proprio profilo: /profile.html (?empty per lo stato senza dati)
import { browserStub } from '../panel-preview/browser-stub';
import type { ProfileInsights } from '@/lib/insights';

const empty = new URLSearchParams(location.search).has('empty');
const data: ProfileInsights = empty
  ? { profileName: 'Io', total: 0, comments: 0, reposts: 0, reactions: 0, acceptance: null, questionRate: null, activity: new Array(14).fill(0), reactionMix: [], topics: [], tone: null, headline: null, summary: 'Ancora pochi dati: reagisci o commenta qualche post.', tip: { key: 'start', params: {} }, snapshotAt: null }
  : {
      profileName: 'Io',
      total: 186,
      comments: 38,
      reposts: 6,
      reactions: 131,
      acceptance: 0.64,
      questionRate: 0.27,
      activity: [3, 5, 0, 2, 7, 4, 1, 0, 6, 9, 4, 3, 8, 5],
      reactionMix: [
        { reaction: 'like', count: 74 },
        { reaction: 'insightful', count: 28 },
        { reaction: 'celebrate', count: 19 },
        { reaction: 'support', count: 6 },
        { reaction: 'funny', count: 4 },
      ],
      topics: [
        { label: 'architetture a eventi', trend: 'up' },
        { label: '.NET', trend: 'flat' },
        { label: 'AI agents', trend: 'up' },
        { label: 'DevEx', trend: 'down' },
        { label: 'cloud cost', trend: 'flat' },
      ],
      tone: { technical: 0.78, curious: 0.42, ironic: 0.25, empathetic: 0.5, concise: 0.66 },
      headline: 'Tecnico, curioso, diretto',
      summary: 'Commenti soprattutto colleghi e lead su architetture e AI, con risposte brevi e concrete.',
      tip: { key: 'rising', params: { topic: 'architetture a eventi' } },
      snapshotAt: Date.now() - 86_400_000,
    };

(globalThis as unknown as { browser: unknown }).browser = {
  ...browserStub,
  runtime: {
    ...browserStub.runtime,
    sendMessage: async (m: { type: string }) => {
      ((window as unknown as { __msgs: unknown[] }).__msgs ??= []).push(m);
      if (m.type === 'insights:get') return data;
      if (m.type === 'profile:synthesize') {
        await new Promise((r) => setTimeout(r, 1500));
        data.snapshotAt = Date.now();
        return { ok: true, updated: true };
      }
      return undefined;
    },
  },
};
// Il controllo "è il tuo profilo" confronta l'URL con la matita di modifica.
history.replaceState(null, '', '/in/dario-demo/');
await import('@/lib/i18n/setup').then((m) => m.initI18n());
const { ProfileInsightsSection } = await import('@/entrypoints/linkedin.content/profile-insights');
new ProfileInsightsSection().start();
