import { storage } from 'wxt/utils/storage';

/** Un'idea di post: testo pronto e un'immagine da cercare o creare. Modulo leggero: lo usa anche il content script. */
export interface PostIdea {
  title: string;
  angle: string;
  text: string;
  image: { description: string; searchQuery: string };
  basedOn: string;
}

/** Ultime idee generate (per riaprirle senza un'altra richiesta). */
export const postIdeasItem = storage.defineItem<{ at: number; hint: string; ideas: PostIdea[] } | null>('local:postIdeas', { fallback: null });

/** Link di ricerca di foto libere per l'immagine suggerita. */
export const imageSearchUrl = (query: string) => `https://unsplash.com/s/photos/${encodeURIComponent(query.trim().replace(/\s+/g, '-'))}`;
