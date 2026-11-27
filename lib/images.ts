import { imageLabel } from './providers/prompt';
import type { ImagePart } from './providers/types';
import type { RawPost } from './types';

/** Lato lungo massimo: abbastanza per leggere grafici e slide, pochi token. */
const MAX_SIDE = 1024;
/** Immagini massime per richiesta, qualunque sia il numero di post. */
export const MAX_IMAGES_PER_BATCH = 8;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Scarica un'immagine dal CDN di LinkedIn e la riduce in JPEG. Null se non si
 * riesce (URL scaduto, permesso mancante, formato non supportato).
 */
export async function loadImage(src: string, fetchImpl: typeof fetch = fetch): Promise<{ mediaType: string; data: string } | null> {
  try {
    const res = await fetchImpl(src, { credentials: 'omit' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;
    if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
      return { mediaType: blob.type, data: toBase64(await blob.arrayBuffer()) };
    }
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
    return { mediaType: 'image/jpeg', data: toBase64(await out.arrayBuffer()) };
  } catch {
    return null;
  }
}

/**
 * Immagini da allegare a un batch: le prime `perPost` di ogni post, nell'ordine
 * dei post (id p1, p2… come nel prompt). Per ogni post si allegano solo immagini
 * consecutive dalla prima, così il prompt può dire «le prime N sono allegate».
 */
export async function attachmentsFor(
  posts: RawPost[],
  perPost: number,
  load: (src: string) => Promise<{ mediaType: string; data: string } | null> = (src) => loadImage(src),
): Promise<{ images: ImagePart[]; counts: Map<string, number> }> {
  const images: ImagePart[] = [];
  const counts = new Map<string, number>();
  for (const [i, post] of posts.entries()) {
    let n = 0;
    for (const img of (post.images ?? []).slice(0, perPost)) {
      if (images.length >= MAX_IMAGES_PER_BATCH) break;
      const loaded = await load(img.src);
      if (!loaded) break;
      n++;
      images.push({ label: imageLabel(`p${i + 1}`, n), ...loaded });
    }
    if (n) counts.set(post.urn, n);
  }
  return { images, counts };
}
