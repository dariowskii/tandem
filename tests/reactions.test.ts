import { describe, expect, it } from 'vitest';
import { learnMenuLabels, reactionFromLabel } from '@/lib/linkedin/reactions';

describe('etichette delle reazioni di LinkedIn', () => {
  it('riconosce le voci attuali del menu in italiano', () => {
    expect(['Consiglia', 'Festeggia', 'Supporto', 'Cuore', 'Geniale', 'Divertente'].map((l) => reactionFromLabel(l))).toEqual(['like', 'celebrate', 'support', 'love', 'insightful', 'funny']);
  });

  it('e quelle precedenti, in inglese e nello stato del pulsante', () => {
    expect(['Celebra', 'Amore', 'Interessante'].map((l) => reactionFromLabel(l))).toEqual(['celebrate', 'love', 'insightful']);
    expect(['Like', 'Celebrate', 'Support', 'Love', 'Insightful', 'Funny'].map((l) => reactionFromLabel(l))).toEqual(['like', 'celebrate', 'support', 'love', 'insightful', 'funny']);
    expect(reactionFromLabel('Stato pulsante reazione: Geniale'.replace(/^stato pulsante reazione:?/i, ''))).toBe('insightful');
  });

  it('ignora ciò che non è una reazione', () => {
    expect(reactionFromLabel('Commenta')).toBeNull();
    expect(reactionFromLabel('Diffondi il post')).toBeNull();
  });
});

describe('etichette imparate dal menu', () => {
  it('mappa le voci del menu per posizione, in qualsiasi lingua', () => {
    const learned = learnMenuLabels(['Recommander', 'Bravo', 'Soutien', 'J’adore', 'Instructif', 'Drôle'])!;
    expect(learned).toEqual({ recommander: 'like', bravo: 'celebrate', soutien: 'support', 'j’adore': 'love', instructif: 'insightful', drôle: 'funny' });
    expect(reactionFromLabel('Bravo', learned)).toBe('celebrate');
    expect(reactionFromLabel('État du bouton de réaction : Bravo', learned)).toBe('celebrate');
  });

  it('scarta ciò che non sembra il menu', () => {
    expect(learnMenuLabels(['Commenta', 'Diffondi'])).toBeNull();
    expect(learnMenuLabels(['a', 'a', 'b', 'c', 'd', 'e'])).toBeNull();
  });

  it('le etichette imparate vincono sul ripiego', () => {
    const learned = learnMenuLabels(['Consiglia', 'Festeggia', 'Supporto', 'Cuore', 'Geniale', 'Divertente'])!;
    expect(reactionFromLabel('Stato pulsante reazione: Cuore', learned)).toBe('love');
  });
});
