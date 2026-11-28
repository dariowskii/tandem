import { describe, expect, it } from 'vitest';
import { adviceDraftsFor, commentUrnFromKey, type CommentAdvice } from '@/lib/comment-advice-store';
import { readComment } from '@/entrypoints/linkedin.content/comment-advisor';

// Struttura ricalcata da un commento in anteprima reale (nov 2026), contenuti inventati.
const HTML = `
<div componentkey="replaceableComment_urn:li:comment:(activity:7531744187524800513,7531783702255902721)">
  <div><div componentkey="CommentComponentReference_x">
    <div><a href="https://www.linkedin.com/in/federico-n/?mini=1"><figure><img alt=""></figure></a></div>
    <div>
      <div><div>
        <a href="https://www.linkedin.com/in/federico-n/"><div><div><div>Federico N. • 1°</div></div><div><p>CTO @ Acme</p></div></div></a>
        <div><p><span>1 giorno</span></p></div>
        <button aria-label="Visualizza altre opzioni per il commento di Federico"></button>
      </div></div>
      <div><div><div><p><span data-testid="expandable-text-box">Bel risultato, come avete gestito i retry?</span></p></div></div></div>
      <div><div><div><button aria-label="Apri il menu delle reazioni"></button></div><div><button aria-label="Rispondi"></button></div></div></div>
    </div>
  </div></div>
</div>`;

describe('commenti in anteprima', () => {
  it("estrae l'URN del commento dal componentkey", () => {
    expect(commentUrnFromKey('replaceableComment_urn:li:comment:(activity:1,2)')).toBe('urn:li:comment:(activity:1,2)');
    expect(commentUrnFromKey('replaceableComment_urn:li:comment:(ugcPost:10,20)')).toBe('urn:li:comment:(ugcPost:10,20)');
    expect(commentUrnFromKey('update-card-focusXYZ')).toBeNull();
  });

  it('legge autore, headline, profilo e testo', () => {
    document.body.innerHTML = HTML;
    const c = readComment(document.body.firstElementChild!);
    expect(c).toEqual({
      urn: 'urn:li:comment:(activity:7531744187524800513,7531783702255902721)',
      authorName: 'Federico N.',
      authorHeadline: 'CTO @ Acme',
      authorUrl: 'https://www.linkedin.com/in/federico-n/',
      text: 'Bel risultato, come avete gestito i retry?',
    });
  });
});

describe('bozze consigliate per un post', () => {
  const a = (reply: string): CommentAdvice => ({ action: reply ? 'reply' : 'react', reaction: null, reason: '', reply, at: 0 });
  const all = {
    'urn:li:comment:(activity:111,1)': a('Risposta al commento 1'),
    'urn:li:comment:(activity:111,2)': a(''),
    'urn:li:comment:(activity:222,3)': a('Altro post'),
  };
  it('prende le risposte dei commenti dello stesso post, o del commento indicato', () => {
    expect(adviceDraftsFor('urn:li:activity:111', undefined, all)).toEqual(['Risposta al commento 1']);
    expect(adviceDraftsFor('token:abc', 'urn:li:comment:(activity:222,3)', all)).toEqual(['Altro post']);
    expect(adviceDraftsFor('token:abc', undefined, all)).toEqual([]);
  });
});

