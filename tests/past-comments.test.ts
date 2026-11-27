// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { myComments } from '@/entrypoints/linkedin.content/past';
import { mergePast, parseCommentUrn, slugOf } from '@/lib/past-comments';

/** Card come quella della pagina attività: post, poi il tuo commento e una risposta di un altro. */
function card(): Element {
  const el = document.createElement('div');
  el.setAttribute('role', 'listitem');
  el.setAttribute('componentkey', 'update-card-focusXYZ');
  el.innerHTML = `
    <p>Dario Varriale ha aggiunto un commento</p>
    <a href="https://www.linkedin.com/in/giulia-verdi/"><p>Giulia Verdi</p></a><p>CTO @ Fintech</p><p>2 g •</p>
    <div data-testid="expandable-text-box">Abbiamo migrato il backend a eventi: tre lezioni.</div>
    <div componentkey="replaceableComment_urn:li:comment:(activity:7532003139692990464,7532039606762946561)">
      <a href="https://www.linkedin.com/in/dario-varriale/"><img alt=""></a>
      <a href="https://www.linkedin.com/in/dario-varriale/">Dario Varriale</a>
      <div data-testid="expandable-text-box">Come avete gestito l’idempotenza?</div>
      <div componentkey="replaceableComment_urn:li:comment:(activity:7532003139692990464,7532039606762946999)">
        <a href="https://www.linkedin.com/in/giulia-verdi/">Giulia Verdi</a>
        <div data-testid="expandable-text-box">Con l’outbox pattern!</div>
      </div>
    </div>`;
  return el;
}

describe('commenti passati', () => {
  it('URN di commento e post, slug del profilo', () => {
    expect(parseCommentUrn('replaceableComment_urn:li:comment:(ugcPost:12,34)')).toEqual({ commentUrn: 'urn:li:comment:(ugcPost:12,34)', postUrn: 'urn:li:ugcPost:12' });
    expect(parseCommentUrn('altro')).toBeNull();
    expect(slugOf('https://www.linkedin.com/in/Dario-Varriale/?x=1')).toBe('dario-varriale');
  });

  it('trova solo i tuoi commenti, con il post a cui rispondono', () => {
    const found = myComments(card(), 'dario-varriale', 'activity');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      commentUrn: 'urn:li:comment:(activity:7532003139692990464,7532039606762946561)',
      postUrn: 'urn:li:activity:7532003139692990464',
      text: 'Come avete gestito l’idempotenza?',
      source: 'activity',
    });
    expect(found[0]!.post).toMatchObject({ authorName: 'Giulia Verdi', urn: 'urn:li:activity:7532003139692990464' });
    expect(found[0]!.post.text).toContain('migrato il backend');
    expect(myComments(card(), 'giulia-verdi', 'feed').map((f) => f.text)).toEqual(['Con l’outbox pattern!']);
  });

  it('niente doppioni: stesso commento, già salvato o ignorato', () => {
    const [c] = myComments(card(), 'dario-varriale', 'activity');
    const first = mergePast({}, [c!, c!], 1);
    expect(first.added).toBe(1);
    const ignored = { [c!.commentUrn]: { ...first.next[c!.commentUrn]!, status: 'ignored' as const } };
    expect(mergePast(ignored, [c!]).added).toBe(0);
    expect(mergePast({}, [{ ...c!, text: '  ' }]).added).toBe(0);
  });
});
