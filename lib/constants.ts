/*
 * Elenchi chiusi condivisi tra background, pagine e content script. Nessuna
 * dipendenza: il content script di LinkedIn li importa senza portarsi dietro zod.
 * Gli schemi di validazione stanno in schema.ts, che li riesporta.
 */
export const ACTIONS = ['comment', 'repost', 'react', 'skip'] as const;
/** Chi è l'autore rispetto all'utente, secondo il modello. */
export const AUDIENCES = ['colleague', 'competitor', 'lead', 'peer', 'other'] as const;
/** Stile della risposta proposta: alimenta il modello di preferenze. */
export const STYLES = ['question', 'insight', 'praise', 'story', 'humor', 'support'] as const;
export type ReplyStyle = (typeof STYLES)[number];
/** Le reazioni di LinkedIn, nell'ordine del menu (lo stesso in ogni lingua). */
export const REACTIONS = ['like', 'celebrate', 'support', 'love', 'insightful', 'funny'] as const;

export type Action = (typeof ACTIONS)[number];
export type Reaction = (typeof REACTIONS)[number];
