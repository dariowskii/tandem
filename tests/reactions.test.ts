import { describe, expect, it } from 'vitest';
import { reactionFromLabel } from '@/lib/linkedin/reactions';

describe('etichette delle reazioni di LinkedIn', () => {
  it('riconosce le voci attuali del menu in italiano', () => {
    expect(['Consiglia', 'Festeggia', 'Supporto', 'Cuore', 'Geniale', 'Divertente'].map(reactionFromLabel)).toEqual(['like', 'celebrate', 'support', 'love', 'insightful', 'funny']);
  });

  it('e quelle precedenti, in inglese e nello stato del pulsante', () => {
    expect(['Celebra', 'Amore', 'Interessante'].map(reactionFromLabel)).toEqual(['celebrate', 'love', 'insightful']);
    expect(['Like', 'Celebrate', 'Support', 'Love', 'Insightful', 'Funny'].map(reactionFromLabel)).toEqual(['like', 'celebrate', 'support', 'love', 'insightful', 'funny']);
    expect(reactionFromLabel('Stato pulsante reazione: Geniale'.replace(/^stato pulsante reazione:?/i, ''))).toBe('insightful');
  });

  it('ignora ciò che non è una reazione', () => {
    expect(reactionFromLabel('Commenta')).toBeNull();
    expect(reactionFromLabel('Diffondi il post')).toBeNull();
  });
});
