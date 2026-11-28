import { personKey } from '@/lib/relationships';
import type { RawPost } from '@/lib/types';
import { SEL } from '../selectors';

/**
 * Link dell'avatar dell'autore del post: stesso profilo del link col nome, ma
 * contiene solo l'immagine (`a > figure`). Nei post "X ha commentato" la card
 * ha anche l'avatar di chi ha commentato: conta solo quello dell'autore.
 */
export function findAvatar(card: Element, post: Pick<RawPost, 'authorUrl'>, own: Element): HTMLElement | null {
  const key = personKey(post.authorUrl);
  if (!key) return null;
  for (const a of card.querySelectorAll<HTMLAnchorElement>(SEL.profileLink)) {
    if (own.contains(a) || a.closest(SEL.commentScope) || a.querySelector('p')) continue;
    if (!a.querySelector('figure, img')) continue;
    if (personKey(a.getAttribute('href')) === key) return a;
  }
  return null;
}

/** Bordo dell'avatar: tondo per le persone, quadrato smussato per le aziende. */
export function avatarRadius(avatar: Element, size: number, offset: number): string {
  const fig = avatar.querySelector('figure') ?? avatar;
  const r = parseFloat(getComputedStyle(fig).borderRadius) || 0;
  return r >= size / 2 - 1 ? '50%' : `${r + offset}px`;
}
