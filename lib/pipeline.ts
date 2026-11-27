import { storage } from 'wxt/utils/storage';

/**
 * Fase del batch in corso, mostrata dai badge in pagina per far vedere il lavoro:
 * memoria (esempi per parole), ricerca semantica (RAG), immagini, modello, salvataggio.
 * Modulo leggero: lo importa anche il content script.
 */
export type PipelinePhase = 'memory' | 'semantic' | 'images' | 'model' | 'saving';
export const pipelineItem = storage.defineItem<{ urns: string[]; phase: PipelinePhase; at: number } | null>('local:pipeline', { fallback: null });
