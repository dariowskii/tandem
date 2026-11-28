// Timeline finta per ?page=options#privacy: contenuti inventati.
import type { TraceRun } from '@/lib/trace';

const now = Date.now();
export const sampleTrace: TraceRun[] = [
  {
    id: 'c1', kind: 'capture', at: now - 300_000, title: '5', status: 'ok', ms: 0,
    steps: [{ key: 'capture', status: 'ok', groups: [
      { title: 'captured', items: [{ text: 'Abbiamo migrato il backend .NET a un’architettura event-driven…', meta: 'Giulia Verdi' }, { text: 'Il nostro sistema a eventi registrava lo stesso pagamento due volte…', meta: 'Luca Bruni' }, { text: 'Quasi 40 anni. A scriverlo oggi fa un certo effetto.', meta: 'Giuliano Giampieri' }] },
      { title: 'filtered', items: [{ text: 'Post sponsorizzato', meta: 'Acme Cloud' }, { text: 'Testo troppo corto', meta: 'Figma' }] },
    ] }],
  },
  {
    id: 'b1', kind: 'batch', at: now - 240_000, title: '2', status: 'ok', ms: 8_400,
    steps: [
      { key: 'posts', status: 'ok', groups: [{ title: 'posts', items: [{ text: 'Il nostro sistema a eventi registrava lo stesso pagamento due volte…', meta: 'Luca Bruni' }, { text: 'Abbiamo migrato il backend .NET…', meta: 'Giulia Verdi' }] }] },
      { key: 'semantic', status: 'ok', ms: 412, summary: '4 esempi su 38 risposte salvate', groups: [
        { title: 'Luca Bruni · Automation Lead | eventi, pagamenti · Il nostro sistema a eventi registrava lo stesso pagamento due volte', items: [{ text: 'Come gestite i messaggi ripetuti quando un consumer fa retry?', meta: '0.791 · handwritten' }, { text: 'Le chiavi di idempotenza ci hanno salvato la contabilità.', meta: '0.612 · ai_edited' }] },
        { title: 'Giulia Verdi · CTO @ Fintech | .NET, architetture · Abbiamo migrato il backend .NET', items: [{ text: 'Bel passo: avete misurato la latenza end-to-end prima e dopo?', meta: '0.701 · curated' }, { text: 'Gli eventi semplificano tutto finché non serve il debug.', meta: '0.544 · ai_used' }] },
      ] },
      { key: 'model', status: 'ok', ms: 7_800, summary: '2 proposte su 2 post · gemma3:4b', groups: [{ title: 'results', items: [{ text: 'comment · 92 — Tema core e autore lead: la domanda sull’idempotenza apre una conversazione.', meta: 'Luca Bruni' }, { text: 'react (insightful) · 71 — Novità tecnica di una collega.', meta: 'Giulia Verdi' }] }] },
      { key: 'saving', status: 'ok' },
    ],
  },
  {
    id: 'a1', kind: 'comment', at: now - 120_000, title: 'Andrea Romeo', status: 'ok', ms: 3_100,
    steps: [
      { key: 'input', status: 'ok', groups: [{ title: 'Il problema è che sui social qualcuno confonde la libertà di espressione…', items: [{ text: 'Post su comunicazione e community', meta: 'Simone Rizzo' }] }] },
      { key: 'result', status: 'ok', ms: 3_100, summary: 'react (insightful) — Commento ragionato ma senza domanda: una reazione basta.' },
    ],
  },
  { id: 'r1', kind: 'batch', at: now - 30_000, title: '6', status: 'warn', ms: 21_000, error: 'Limite di richieste raggiunto: riprovo tra 40 s.', steps: [{ key: 'memory', status: 'warn', ms: 120, summary: '6 esempi su 38 risposte salvate · ricerca semantica non disponibile, per parole', groups: [] }] },
  { id: 'i1', kind: 'interaction', at: now - 10_000, title: 'reaction', status: 'ok', ms: 0, steps: [{ key: 'saved', status: 'ok', summary: 'celebrate', groups: [{ title: 'Luca Bruni', items: [{ text: 'Abbiamo automatizzato il ciclo di fatturazione…' }] }] }] },
];
