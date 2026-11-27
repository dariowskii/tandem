import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { extractPost } from '@/entrypoints/linkedin.content/extract';
import { candidateSelectors, guessAuthorElement, guessTextElement, inferSelectors, snapToCard } from '@/entrypoints/linkedin.content/picker/infer';
import { cardQuery, DEFAULT_SELECTORS } from '@/entrypoints/linkedin.content/selectors';

const original = readFileSync('tests/fixtures/feed-sdui.html', 'utf8');

/** Simula un redesign di LinkedIn: cambiano testid, attributi e ruoli. */
const redesigned = original
  .replaceAll('data-testid="mainFeed"', 'data-testid="feed-stream-v2"')
  .replaceAll('role="listitem" componentkey="update-card-focus', 'data-post-card="true" data-key="post-')
  .replaceAll('data-testid="expandable-text-box"', 'data-testid="post-commentary"');

describe('picker: inferenza selettori', () => {
  beforeEach(() => {
    document.body.innerHTML = redesigned;
  });

  it('con i selettori di default non riconosce più nessun post', () => {
    expect(document.querySelectorAll(cardQuery(DEFAULT_SELECTORS))).toHaveLength(0);
  });

  it('snapToCard risale dal testo alla card', () => {
    const textNode = document.querySelector('[data-testid="post-commentary"]')!;
    const card = snapToCard(textNode)!;
    expect(card.getAttribute('data-post-card')).toBe('true');
  });

  it('ricava selettori che ritrovano tutti i post', () => {
    const card = document.querySelectorAll('[data-post-card]')[2]!;
    const result = inferSelectors(card)!;
    expect(result).not.toBeNull();
    expect(result.overrides.card).toMatch(/data-post-card|data-key/);
    expect(result.overrides.text).toContain('post-commentary');
    expect(result.posts.map((p) => p.authorName)).toEqual(['Luca Bruni', 'Acme Cloud', 'Giulia Verdi']);
  });

  it('il testo indovinato è il corpo del post, non il commento', () => {
    const card = document.querySelectorAll('[data-post-card]')[1]!;
    expect(guessTextElement(card)?.getAttribute('data-testid')).toBe('post-commentary');
  });

  it('scarta le parti generate degli attributi', () => {
    const el = document.querySelector('[data-key]')!;
    expect(candidateSelectors(el)).toContain('[data-key^="post-"]');
    expect(candidateSelectors(el).some((s) => s.includes('AAAA'))).toBe(false);
  });

  it('gli override si applicano a extractPost', () => {
    const result = inferSelectors(document.querySelectorAll('[data-post-card]')[0]!)!;
    const post = extractPost(result.cards[0]!, () => undefined, 0, result.selectors)!;
    expect(post.text).toContain('fatturazione');
    expect(post.urn).toBe('urn:li:activity:7000000000000000001');
  });

  it('sul markup attuale ritrova selettori equivalenti ai default', () => {
    document.body.innerHTML = original;
    const result = inferSelectors(document.querySelectorAll(cardQuery(DEFAULT_SELECTORS))[0]!)!;
    expect(result.overrides.card).toContain('update-card-');
    expect(result.overrides.feed).toContain('mainFeed');
    expect(result.posts).toHaveLength(3);
  });

  it("l'autore indovinato non è il nome nella riga di contesto", () => {
    const card = document.querySelectorAll('[data-post-card]')[0]!;
    const author = guessAuthorElement(card, guessTextElement(card));
    expect(author?.textContent?.replace(/\s+/g, ' ').trim()).toMatch(/^Luca Bruni/);
  });

  it('snapToCard trova la card anche quando ogni card è avvolta da più wrapper (feed reale)', () => {
    document.body.innerHTML = original;
    const feed = document.querySelector('[data-testid="mainFeed"]')!;
    // Come nel feed SDUI: lista > lazy-mount > display-contents > div > expanded > listitem.
    for (const card of [...feed.querySelectorAll(':scope > [componentkey^="update-card-"]')]) {
      const wrap = document.createElement('div');
      wrap.setAttribute('data-lazy-mount-id', Math.random().toString(36).slice(2));
      wrap.innerHTML = '<div data-display-contents="true"><div><div class="expanded"></div></div></div>';
      card.replaceWith(wrap);
      wrap.querySelector('.expanded')!.append(card);
    }
    // Commenti in anteprima dentro la prima card: non devono diventare la "card".
    const first = feed.querySelector('[componentkey^="update-card-"]')!;
    const comments = document.createElement('div');
    for (let i = 0; i < 3; i++) {
      comments.insertAdjacentHTML(
        'beforeend',
        `<div><a href="https://www.linkedin.com/in/c${i}/"><p>Commentatore ${i}</p></a><span>Un commento abbastanza lungo da sembrare un post vero e proprio, numero ${i}.</span></div>`,
      );
    }
    first.append(comments);

    const fromText = snapToCard(document.querySelectorAll('[data-testid="expandable-text-box"]')[3]!)!; // testo della 3ª card
    expect(fromText.getAttribute('componentkey')).toMatch(/^update-card-focus/);
    const fromComment = snapToCard(comments.children[1]!.querySelector('span')!)!;
    expect(fromComment).toBe(first);
  });
});
