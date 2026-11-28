import { describe, expect, it } from 'vitest';
import { normalizeProfile, RelationsSchema } from '@/lib/profiles';
import { buildSystemPrompt, buildUserPrompt } from '@/lib/providers/prompt';
import { classifyAuthor, manualRelation, personKey } from '@/lib/relationships';
import { parseAnalysis } from '@/lib/schema';

const relations = RelationsSchema.parse({
  myCompany: ['Webion'],
  colleagues: ['Marcello Peano'],
  competitors: ['DataLab'],
  targetRoles: ['CTO', 'Head of IT'],
  targetIndustries: ['Fintech'],
  targetCompanies: ['Ferrari'],
  watchlist: ['Giulia Verdi'],
});

const author = (authorName: string, authorHeadline?: string) => ({ authorName, authorHeadline });

describe('classifyAuthor', () => {
  it('riconosce i colleghi da azienda in headline o da nome', () => {
    expect(classifyAuthor(author('Laura Bianchi', 'Head of Engineering @ Webion'), relations)).toEqual({ kind: 'colleague', match: 'Webion' });
    expect(classifyAuthor(author('Marcello Peano', 'Progetti e innovazione'), relations)?.kind).toBe('colleague');
  });

  it('il collega vince anche se la headline contiene un ruolo target', () => {
    expect(classifyAuthor(author('Anna', 'CTO @ Webion'), relations)?.kind).toBe('colleague');
  });

  it('riconosce competitor, persone da seguire e lead', () => {
    expect(classifyAuthor(author('Marco Rossi', 'Founder @ DataLab'), relations)?.kind).toBe('competitor');
    expect(classifyAuthor(author('Giulia Verdi', 'Speaker'), relations)?.kind).toBe('watch');
    expect(classifyAuthor(author('Paolo', 'CTO @ Fintech Spa'), relations)).toEqual({ kind: 'lead', match: 'CTO · Fintech' });
    expect(classifyAuthor(author('Sara', 'Buyer @ Ferrari'), relations)?.kind).toBe('lead');
  });

  it('confronta parole intere, senza accenti e maiuscole', () => {
    expect(classifyAuthor(author('Luca', 'Director at Datalabs Inc'), relations)).toBeNull();
    expect(classifyAuthor(author('Luca', 'cto presso una startup'), relations)?.kind).toBe('lead');
    expect(classifyAuthor(author('Luca', 'Senior Architect'), relations)).toBeNull();
  });
});

describe('prompt e schema con le relazioni', () => {
  const profile = normalizeProfile({ id: 'p', name: 'Azienda', relations });

  it('il prompt descrive chi è chi e le regole di ingaggio', () => {
    const system = buildSystemPrompt(profile);
    expect(system).toContain('Competitors: DataLab');
    expect(system).toContain('Never "repost"');
  });

  it('ogni post porta la relazione calcolata', () => {
    const { text } = buildUserPrompt(
      [{ urn: 'u', url: '', hasRealUrn: true, authorName: 'Marco', authorHeadline: 'Founder @ DataLab', text: 'ciao', isPromoted: false, capturedAt: 0 }],
      profile,
    );
    expect(text).toContain('relationship: competitor');
  });

  it('il segnale lead resta solo per i lead', () => {
    const base = { relevance: 70, action: 'comment', reaction: 'like', commentDraft: 'x', repostText: null, reason: 'r' };
    const out = parseAnalysis(
      {
        suggestions: [
          { ...base, postId: 'p1', audience: 'lead', leadSignal: ' Sta assumendo sviluppatori ' },
          { ...base, postId: 'p2', audience: 'peer', leadSignal: 'non dovrebbe esserci' },
          { ...base, postId: 'p3' },
        ],
      },
      new Set(['p1', 'p2', 'p3']),
    );
    expect(out.map((s) => [s.audience, s.leadSignal])).toEqual([
      ['lead', 'Sta assumendo sviluppatori'],
      ['peer', null],
      ['other', null],
    ]);
  });
});

describe('normalizeProfile', () => {
  it('completa i profili salvati prima delle relazioni e non blocca su dati parziali', () => {
    expect(normalizeProfile({ id: 'x', name: 'Vecchio' }).relations.amplifyColleagues).toBe(true);
    expect(normalizeProfile({ id: 'x', name: '' }).name).toBe('Profilo');
  });
});

describe('persone etichettate a mano', () => {
  const tagged = RelationsSchema.parse({
    ...relations,
    people: {
      '/in/paolo-rossi': { name: 'Paolo Rossi', kind: 'competitor', at: 1 },
      '/in/luca-cto': { name: 'Luca', kind: 'none', at: 1 },
      '/company/acme': { name: 'Acme', kind: 'lead', at: 1 },
    },
  });
  const by = (authorName: string, authorUrl: string, authorHeadline?: string) => ({ authorName, authorHeadline, authorUrl });

  it('normalizza gli URL dei profili e scarta il resto', () => {
    expect(personKey('https://www.linkedin.com/in/Paolo-Rossi/?miniProfileUrn=x')).toBe('/in/paolo-rossi');
    expect(personKey('/company/acme/')).toBe('/company/acme');
    expect(personKey('https://www.linkedin.com/feed/update/urn:li:activity:1/')).toBeNull();
    expect(personKey(undefined)).toBeNull();
  });

  it("l'etichetta a mano vince sulle regole", () => {
    // La headline direbbe collega (Webion), ma l'utente l'ha segnato come competitor.
    expect(classifyAuthor(by('Paolo Rossi', 'https://www.linkedin.com/in/paolo-rossi/', 'Dev @ Webion'), tagged)).toEqual({ kind: 'competitor', match: 'Paolo Rossi' });
    expect(classifyAuthor(by('Acme', 'https://www.linkedin.com/company/acme/'), tagged)?.kind).toBe('lead');
  });

  it('«nessuna» spegne le regole, gli omonimi non ereditano', () => {
    expect(classifyAuthor(by('Luca', '/in/luca-cto/', 'CTO @ Fintech Spa'), tagged)).toBeNull();
    expect(manualRelation(by('Luca', '/in/luca-cto/'), tagged)).toBe('none');
    // Stesso nome, altro profilo: valgono le regole.
    expect(classifyAuthor(by('Paolo Rossi', '/in/paolo-rossi-2/', 'Dev @ Webion'), tagged)?.kind).toBe('colleague');
  });
});
