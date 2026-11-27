import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { extractPost } from '@/entrypoints/linkedin.content/extract';
import { SEL } from '@/entrypoints/linkedin.content/selectors';
import { extractUrnPairs, tokenFromComponentKey } from '@/lib/linkedin/urn-map';

const html = readFileSync('tests/fixtures/feed-sdui.html', 'utf8');
const rsc = readFileSync('tests/fixtures/rsc-pagination.txt', 'utf8');

describe('urn map', () => {
  it('estrae le coppie token → URN dal payload RSC', () => {
    const pairs = extractUrnPairs(rsc);
    expect(pairs).toEqual([
      ['C'.repeat(42) + '3', 'urn:li:activity:7000000000000000003'],
      ['B'.repeat(42) + '2', 'urn:li:ugcPost:7000000000000000005'],
    ]);
  });

  it('ricava il token dal componentkey', () => {
    expect(tokenFromComponentKey(`update-card-focus${'A'.repeat(42)}1FeedType_MAIN_FEED_RELEVANCE`)).toBe('A'.repeat(42) + '1');
    expect(tokenFromComponentKey('container-update-list_mainFeed-lazy-container')).toBeNull();
  });
});

describe('extractPost', () => {
  let cards: Element[];
  const map = new Map(extractUrnPairs(rsc));
  const lookup = (t: string) => map.get(t);

  beforeEach(() => {
    document.body.innerHTML = html;
    cards = [...document.querySelectorAll(`${SEL.feed} ${SEL.card}`)];
  });

  it('trova solo le card dei post', () => {
    expect(cards).toHaveLength(4);
  });

  it('post con contesto e commento in anteprima: URN dal DOM', () => {
    const post = extractPost(cards[0]!, lookup, 1)!;
    expect(post).toMatchObject({
      urn: 'urn:li:activity:7000000000000000001',
      url: 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/',
      hasRealUrn: true,
      authorName: 'Luca Bruni',
      authorHeadline: 'Automation Lead | AI Agents',
      authorUrl: 'https://www.linkedin.com/in/luca-bruni/',
      postedAgo: '9h',
      isPromoted: false,
      context: 'Anna Neri ha aggiunto un commento',
    });
    expect(post.text).toBe(
      'Abbiamo automatizzato il ciclo di fatturazione con agenti AI. Risultato: tre giorni in meno di chiusura mensile.',
    );
  });

  it('post sponsorizzato di azienda', () => {
    const post = extractPost(cards[1]!, lookup)!;
    expect(post).toMatchObject({
      authorName: 'Acme Cloud',
      authorHeadline: undefined,
      isPromoted: true,
      urn: 'urn:li:ugcPost:7000000000000000005',
      context: undefined,
    });
  });

  it('post con URN solo nel payload RSC', () => {
    const post = extractPost(cards[2]!, lookup)!;
    expect(post).toMatchObject({
      urn: 'urn:li:activity:7000000000000000003',
      authorName: 'Giulia Verdi',
      authorHeadline: 'CTO @ Fintech',
      postedAgo: '2 g',
    });
  });

  it('senza URN usa token e link di ricerca', () => {
    const post = extractPost(cards[2]!, () => undefined)!;
    expect(post.hasRealUrn).toBe(false);
    expect(post.urn).toBe(`token:${'C'.repeat(42)}3`);
    expect(post.url).toContain('/search/results/content/?keywords=');
  });

  it('ignora card senza autore o testo', () => {
    expect(extractPost(cards[3]!, lookup)).toBeNull();
  });
});

describe('post ricondivisi', () => {
  beforeEach(() => {
    document.body.innerHTML = readFileSync('tests/fixtures/reshare.html', 'utf8');
  });

  it('separa commento di chi condivide e post originale', () => {
    const card = document.querySelectorAll(SEL.card)[0]!;
    const post = extractPost(card, () => undefined)!;
    expect(post).toMatchObject({
      authorName: 'Silvio Viscuso',
      authorHeadline: 'Full Stack Developer',
      postedAgo: '3m',
      text: "Da tenere d'occhio per chi fa app mobile 🤯",
      reshare: {
        authorName: 'Mike Grabowski',
        authorHeadline: 'Founder & CEO | Expert engineering',
        authorUrl: 'https://www.linkedin.com/in/mike/',
      },
    });
    expect(post.reshare!.text).toContain('cold starts');
  });

  it('ricondivisione senza commento: il testo resta del post originale', () => {
    const post = extractPost(document.querySelectorAll(SEL.card)[1]!, () => undefined)!;
    expect(post.authorName).toBe('Anna Neri');
    expect(post.text).toBe('');
    expect(post.reshare).toMatchObject({ authorName: 'Acme Cloud', text: expect.stringContaining('piattaforma') });
    expect(post.url).toContain('piattaforma');
  });
});
