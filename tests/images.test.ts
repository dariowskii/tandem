// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { extractImages } from '@/entrypoints/linkedin.content/extract';
import { DEFAULT_SELECTORS } from '@/entrypoints/linkedin.content/selectors';
import { attachmentsFor, MAX_IMAGES_PER_BATCH } from '@/lib/images';
import { normalizeProfile } from '@/lib/profiles';
import { buildUserPrompt } from '@/lib/providers/prompt';
import type { RawPost } from '@/lib/types';

const CDN = 'https://media.licdn.com/dms/image/v2/ABC';

describe('immagini dei post', () => {
  it('prende le immagini di contenuto, scarta avatar e loghi, pulisce gli alt generici', () => {
    const card = document.createElement('div');
    card.innerHTML = `
      <a href="/in/x"><img src="${CDN}/profile-displayphoto-shrink_100_100/0" alt="Foto di Mario"></a>
      <img src="${CDN}/company-logo_100_100/0" alt="Logo">
      <img src="${CDN}/feedshare-shrink_800/0?e=1" alt="Grafico dei ricavi 2025 per trimestre">
      <img src="${CDN}/feedshare-shrink_800/1?e=1" alt="Nessuna descrizione alternativa per questa immagine">
      <img src="${CDN}/feedshare-shrink_800/0?e=2" alt="duplicata">
      <img src="https://static.licdn.com/aero/icon.svg" alt="icona">`;
    expect(extractImages(card, DEFAULT_SELECTORS)).toEqual([
      { src: `${CDN}/feedshare-shrink_800/0?e=1`, alt: 'Grafico dei ricavi 2025 per trimestre' },
      { src: `${CDN}/feedshare-shrink_800/1?e=1`, alt: undefined },
    ]);
  });

  const post = (urn: string, n: number): RawPost => ({
    urn,
    url: '',
    hasRealUrn: true,
    authorName: 'A',
    text: 'Testo',
    isPromoted: false,
    capturedAt: 0,
    images: Array.from({ length: n }, (_, i) => ({ src: `${CDN}/feedshare/${urn}-${i}`, alt: i === 0 ? 'Slide con KPI' : undefined })),
  });

  it('nel prompt: descrizioni sempre, riferimento solo per le immagini allegate', () => {
    const p = post('u1', 2);
    const { text } = buildUserPrompt([p], { ...normalizeProfile({}), attachments: new Map([['u1', 1]]) });
    expect(text).toContain('--- images ---');
    expect(text).toContain('- image 1 (attached as p1-img1): "Slide con KPI"');
    expect(text).toContain('- image 2: no description');
  });

  it('allegati: prime N per post, consecutive, con tetto per batch', async () => {
    const ok = async () => ({ mediaType: 'image/jpeg', data: 'AAAA' });
    const { images, counts } = await attachmentsFor([post('a', 3), post('b', 1)], 2, ok);
    expect(images.map((i) => i.label)).toEqual(['p1-img1', 'p1-img2', 'p2-img1']);
    expect(counts).toEqual(new Map([['a', 2], ['b', 1]]));

    const failSecond = async (src: string) => (src.endsWith('-1') ? null : { mediaType: 'image/jpeg', data: 'A' });
    expect((await attachmentsFor([post('c', 3)], 3, failSecond)).counts.get('c')).toBe(1);

    const many = Array.from({ length: 10 }, (_, i) => post(`m${i}`, 2));
    expect((await attachmentsFor(many, 2, ok)).images).toHaveLength(MAX_IMAGES_PER_BATCH);
  });
});
