import type { Interaction, Origin } from './types';

const DAY = 86_400_000;

/** Peso base per origine del testo: ciò che l'utente scrive o sceglie vale di più. */
export function originWeight(origin: Origin | undefined, editRatio = 0): number {
  switch (origin) {
    case 'curated':
      return 3.0;
    case 'handwritten':
      return 2.5;
    case 'ai_edited':
      return 1.3 + 0.7 * Math.max(0, Math.min(1, editRatio));
    case 'ai_used':
    default:
      return 1.0;
  }
}

/** Moltiplicatore delle stelle date nell'allenamento. */
export function starWeight(stars: number | undefined): number {
  return stars ? ({ 1: 0.6, 2: 1.0, 3: 1.6, 4: 2.4, 5: 3.0 } as Record<number, number>)[stars] ?? 1 : 1;
}

/** Riutilizzo: cresce piano, senza dominare. */
export function usageWeight(usedCount: number): number {
  return 1 + 0.15 * Math.log2(1 + Math.max(0, usedCount));
}

/** Le risposte scelte o scritte dall'utente non "invecchiano". */
function isTimeless(i: Interaction): boolean {
  return i.origin === 'curated' || i.origin === 'handwritten' || (i.rating?.stars ?? 0) >= 4;
}

/** Decadimento con emivita 120 giorni, mai sotto 0.5. */
export function recencyWeight(i: Interaction, now = Date.now()): number {
  if (isTimeless(i)) return 1;
  const age = Math.max(0, now - i.updatedAt) / DAY;
  return Math.max(0.5, 0.5 ** (age / 120));
}

/**
 * Valore complessivo di un'interazione testuale come esempio da imitare.
 * Un "no" nell'allenamento vale 0: è un esempio negativo, solo per il modello di preferenze.
 */
export function interactionWeight(i: Interaction, now = Date.now()): number {
  if (i.rating && !i.rating.liked) return 0;
  const base = originWeight(i.origin, i.editRatio) * (i.rating?.stars ? starWeight(i.rating.stars) : 1);
  return base * usageWeight(i.usedCount) * recencyWeight(i, now) * outcomeWeight(i.outcome);
}

/** L'esito reale pesa sugli esempi: ciò che ha portato risposte o contatti si imita di più. */
export function outcomeWeight(outcome: Interaction['outcome']): number {
  return outcome === 'connection' ? 1.6 : outcome === 'replies' ? 1.3 : outcome === 'none' ? 0.8 : 1;
}

/** Bonus di contesto in fase di retrieval. */
export function contextBonus(i: Interaction, ctx: { relation?: string; action?: string }): number {
  let b = 1;
  if (ctx.relation && ctx.relation !== 'other' && i.context.relation === ctx.relation) b += 0.1;
  if (ctx.action && i.action === ctx.action) b += 0.1;
  return b;
}

/** Origine di un testo copiato o pubblicato, a partire dalla bozza AI (se c'era). */
export function originFor(params: { curated: boolean; via: 'panel' | 'linkedin'; ratio: number; hadDraft: boolean }): Origin {
  if (params.curated) return 'curated';
  // Pubblicato dal box di LinkedIn senza (o quasi senza) relazione con la bozza: scritto a mano.
  if (params.via === 'linkedin' && (!params.hadDraft || params.ratio > 0.6)) return 'handwritten';
  if (!params.hadDraft) return 'handwritten';
  return params.ratio < 0.05 ? 'ai_used' : 'ai_edited';
}
