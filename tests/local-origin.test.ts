import { describe, expect, it } from 'vitest';
import { localOriginRule } from '@/lib/local-origin';

describe('regola per i server locali (Ollama)', () => {
  it("toglie solo l'header Origin, solo verso localhost, solo per le richieste dell'estensione", () => {
    const r = localOriginRule();
    expect(r.action).toEqual({ type: 'modifyHeaders', requestHeaders: [{ header: 'origin', operation: 'remove' }] });
    expect(r.condition.requestDomains).toEqual(['localhost', '127.0.0.1']);
    // Le pagine web hanno sempre una scheda: le loro richieste restano intatte.
    expect(r.condition.tabIds).toEqual([-1]);
  });
});
