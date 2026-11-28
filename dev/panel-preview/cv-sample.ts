// Dati finti per ?page=cv (profilo importato e CV generato): contenuti inventati.
import type { CvDraft } from '@/lib/cv';
import type { LinkedInProfileData } from '@/lib/linkedin-profile';

export const sampleLinkedIn: LinkedInProfileData = {
  key: '/in/dario-demo',
  url: 'https://www.linkedin.com/in/dario-demo/',
  syncedAt: Date.now() - 3_600_000,
  name: 'Dario Demo',
  headline: 'Software Engineer @ Webion',
  location: 'Modena, Italia',
  about: '',
  sections: { experience: 'Esperienza\nSoftware Engineer\nWebion' },
};

export const sampleCv = (layout: 'classic' | 'modern' | 'compact'): CvDraft => ({
  key: '/in/dario-demo',
  at: Date.now() - 600_000,
  style: '',
  cv: {
    theme: { layout, font: layout === 'classic' ? 'serif' : 'sans', accent: layout === 'modern' ? '#4338ca' : '#0a4a8a' },
    name: 'Dario Demo',
    title: 'Software Engineer · Flutter & .NET',
    location: 'Modena, Italia',
    summary:
      'Sviluppatore software con esperienza su app mobili multipiattaforma e backend .NET. Organizzo community tecniche a Modena e porto in azienda pratiche concrete su architetture a eventi e AI.',
    sections: [
      {
        kind: 'experience',
        title: 'Esperienza',
        items: [
          { heading: 'Software Engineer', subheading: 'Webion', meta: 'nov 2026 – oggi · Modena', text: '', bullets: ['Sviluppo di applicazioni Flutter e servizi .NET per clienti enterprise.', 'Introduzione di pipeline di test automatici sui progetti mobili.'] },
          { heading: 'Responsabile organizzativo', subheading: 'Machine Learning Modena', meta: 'set 2024 – oggi', text: '', bullets: ['Organizzazione di eventi con speaker del settore e aziende del territorio.'] },
          { heading: 'Responsabile organizzativo', subheading: 'Flutter Modena', meta: 'gen 2023 – oggi', text: '', bullets: ['Coordinamento di meetup per sviluppatori Flutter.', 'Cura dei contenuti e delle relazioni con gli sponsor.'] },
        ],
      },
      { kind: 'education', title: 'Formazione', items: [{ heading: 'Diploma, Informatica', subheading: 'I.I.S. Fermo Corni', meta: '2014 – 2019', text: '', bullets: [] }] },
      {
        kind: 'skills',
        title: 'Competenze',
        items: [
          { heading: 'Mobile', subheading: '', meta: '', text: 'Flutter, Dart, Android', bullets: [] },
          { heading: 'Backend', subheading: '', meta: '', text: '.NET, C#, SQL, architetture a eventi', bullets: [] },
        ],
      },
      { kind: 'certifications', title: 'Certificazioni', items: [{ heading: 'Machine Learning Masterclass', subheading: 'Data Masters', meta: 'mag 2025', text: '', bullets: [] }] },
    ],
  },
});
