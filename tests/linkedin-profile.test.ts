import { describe, expect, it } from 'vitest';
import { parseCv, profileForCv } from '@/lib/cv';
import { cleanSectionText, detailSlugsFrom, profileDigest, type LinkedInProfileData } from '@/lib/linkedin-profile';

const profile: LinkedInProfileData = {
  key: '/in/dario-demo',
  url: 'https://www.linkedin.com/in/dario-demo/',
  syncedAt: 1,
  name: 'Dario Demo',
  headline: 'SWE @ Webion',
  location: 'Modena, Italia',
  about: 'Spingo roba tech buona nelle aziende.',
  sections: { experience: 'Esperienza\nSoftware Engineer\nWebion · A tempo pieno', skills: 'Competenze\nFlutter\n.NET' },
};

describe('profilo LinkedIn importato', () => {
  it('pulisce il testo: righe vuote, ripetute e pulsanti via', () => {
    expect(cleanSectionText('Esperienza\n\nSoftware Engineer\nSoftware Engineer\n  Webion   ·  A tempo pieno \nMostra tutto\nPresente\nPresente\n')).toBe(
      'Esperienza\nSoftware Engineer\nWebion · A tempo pieno\nPresente',
    );
    expect(cleanSectionText('abc\ndef\nghi', 5)).toBe('abc\nd');
  });

  it('trova le pagine di dettaglio note, una volta sola, senza query', () => {
    const hrefs = [
      'https://www.linkedin.com/in/x/details/experience/',
      '/in/x/details/add-connected-account/',
      '/in/x/details/education/edit/forms/582250962/',
      '/in/x/details/volunteer-experiences/edit/forms/1/',
      '/in/x/details/skills/?detailScreenTabIndex=0',
      '/in/x/details/experience/',
      '/in/x/edit/intro/',
    ];
    expect(detailSlugsFrom(hrefs)).toEqual(['experience', 'education', 'skills', 'volunteering-experiences']);
  });

  it('riassunto breve per i prompt, vuoto senza importazione', () => {
    const d = profileDigest(profile);
    expect(d).toContain('Dario Demo — SWE @ Webion (Modena, Italia)');
    expect(d).toContain('Skills: Competenze · Flutter · .NET');
    expect(profileDigest(null)).toBe('');
  });
});

describe('curriculum', () => {
  it('il prompt contiene tutte le sezioni importate, come dati', () => {
    const text = profileForCv(profile);
    expect(text.startsWith('<profile>')).toBe(true);
    expect(text).toContain('## Experience\nEsperienza\nSoftware Engineer');
    expect(text).toContain('## About\nSpingo roba tech');
  });

  it('valida la risposta: tema chiuso, voci e sezioni vuote via, nome dal profilo', () => {
    const cv = parseCv(
      {
        theme: { layout: 'brutalist', font: 'sans', accent: 'red; background:url(x)' },
        name: '',
        title: ' Software  Engineer ',
        location: 'Modena',
        summary: 'Sviluppatore.',
        sections: [
          { kind: 'experience', title: 'Esperienza', items: [{ heading: 'SWE', subheading: 'Webion', meta: '2026 – oggi', text: '', bullets: ['Fatto X', ' '] }, { heading: '', subheading: '', meta: '', text: '', bullets: [] }] },
          { kind: 'skills', title: 'Competenze', items: [] },
          { kind: 'nonsense', title: 'Altro', items: [{ heading: 'Volontariato', subheading: '', meta: '', text: 'Insieme a Noi', bullets: [] }] },
        ],
      },
      profile,
    );
    expect(cv.theme).toEqual({ layout: 'classic', font: 'sans', accent: '#0a66c2' });
    expect(cv.name).toBe('Dario Demo');
    expect(cv.title).toBe('Software Engineer');
    expect(cv.sections.map((s) => s.title)).toEqual(['Esperienza', 'Altro']);
    expect(cv.sections[0]!.items).toHaveLength(1);
    expect(cv.sections[0]!.items[0]!.bullets).toEqual(['Fatto X']);
    expect(cv.sections[1]!.kind).toBe('other');
  });
});
