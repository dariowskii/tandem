import { describe, expect, it } from 'vitest';
import { mmr, retrieveExamples } from '@/lib/memory';
import { Bm25, tokens } from '@/lib/memory/lexical';
import type { Interaction } from '@/lib/memory/types';
import { normalizeProfile } from '@/lib/profiles';
import type { RawPost } from '@/lib/types';

const profile = normalizeProfile({ id: 'p1', name: 'Test' });
const ix = (id: string, excerpt: string, text: string, over: Partial<Interaction> = {}): Interaction => ({
  id, urn: id, profileId: 'p1', type: 'comment', at: 0, updatedAt: Date.now(), usedCount: 1,
  context: { author: 'A', relation: 'other', topics: [], excerpt }, text, origin: 'ai_used', ...over,
});
const post = (urn: string, text: string): RawPost => ({ urn, url: '', hasRealUrn: true, authorName: 'B', text, isPromoted: false, capturedAt: 0 });

describe('BM25', () => {
  it('toglie stopword e accenti', () => {
    expect(tokens('Il caffè è più buono')).toEqual(['caffe', 'buono']);
  });

  it('trova il post più simile', () => {
    const idx = new Bm25(
      [
        { id: 'flutter', t: 'Impeller e performance di Flutter su Android' },
        { id: 'dotnet', t: 'Migrazione del backend .NET a microservizi ed eventi' },
        { id: 'hr', t: 'Nuovo ruolo come Head of People' },
      ],
      (d) => d.t,
    );
    expect(idx.search('backend .NET eventi idempotenza')[0]!.item.id).toBe('dotnet');
  });
});

describe('esempi per post', () => {
  const memory = [
    ix('a', 'migrazione backend .NET ad eventi', 'Come gestite l’idempotenza dei consumer?', { origin: 'curated' }),
    ix('b', 'migrazione backend .NET ad eventi distribuiti', 'Bel lavoro, complimenti al team!'),
    ix('c', 'Flutter Impeller performance', 'Avete misurato su dispositivi entry-level?', { origin: 'handwritten' }),
    ix('d', 'backend .NET eventi', 'Risposta bocciata', { rating: { liked: false } }),
  ];

  it('ogni post riceve le risposte pertinenti, pesate per origine, mai quelle bocciate', async () => {
    const res = await retrieveExamples([post('p1', 'Il nostro backend .NET passa a eventi'), post('p2', 'Flutter Impeller su Android')], profile, memory, { k: 2 });
    expect(res.get('p1')!.map((i) => i.id)[0]).toBe('a');
    expect(res.get('p1')!.map((i) => i.id)).not.toContain('d');
    expect(res.get('p2')!.map((i) => i.id)).toEqual(['c']);
  });

  it('MMR scarta gli esempi quasi identici', () => {
    const picked = mmr(
      [
        { interaction: ix('1', '', 'Ottimo lavoro sul backend eventi'), score: 1 },
        { interaction: ix('2', '', 'Ottimo lavoro sul backend eventi!'), score: 0.95 },
        { interaction: ix('3', '', 'Che latenza misurate in produzione?'), score: 0.8 },
      ],
      2,
      0.5,
    );
    expect(picked.map((i) => i.id)).toEqual(['1', '3']);
  });

  it('nessun esempio se k = 0', async () => {
    expect((await retrieveExamples([post('p1', 'backend')], profile, memory, { k: 0 })).size).toBe(0);
  });
});
