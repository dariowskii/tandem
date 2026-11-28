import './preview.css';
import { browserStub } from './browser-stub';

// Il side panel usa `browser` come globale (auto-import di WXT).
(globalThis as unknown as { browser: unknown }).browser = browserStub;

const params = new URLSearchParams(location.search);
const scenario = params.get('scenario') ?? 'main';
// ?page=options mostra la pagina delle impostazioni (es. #memory) con gli stessi dati finti.
const options = params.get('page') === 'options';
// ?page=cv mostra la pagina del curriculum (&layout=classic|modern|compact, &empty per lo stato senza profilo).
const cv = params.get('page') === 'cv';
const [{ seed }, { createRoot }, { default: App }, { I18nRoot }] = await Promise.all([
  import('./seed'),
  import('react-dom/client'),
  cv ? import('@/entrypoints/cv/App') : options ? import('@/entrypoints/options/App') : import('@/entrypoints/sidepanel/App'),
  import('@/lib/i18n/react'),
]);
await seed(scenario);
if (cv && !params.has('empty')) {
  const [{ sampleCv, sampleLinkedIn }, { cvDraftItem }, { linkedinProfilesItem }] = await Promise.all([import('./cv-sample'), import('@/lib/cv'), import('@/lib/linkedin-profile')]);
  await linkedinProfilesItem.setValue({ [sampleLinkedIn.key]: sampleLinkedIn });
  await cvDraftItem.setValue(sampleCv((params.get('layout') as 'classic' | 'modern' | 'compact') ?? 'classic'));
}
// ?lang=en|it forza la lingua dell'interfaccia.
if (params.get('lang')) {
  const { settingsItem } = await import('@/lib/settings');
  await settingsItem.setValue({ ...(await settingsItem.getValue()), uiLanguage: params.get('lang')! });
}
const root = document.getElementById('root')!;
if (options || cv) Object.assign(root.style, { maxWidth: 'none', height: 'auto', border: 'none' });
createRoot(root).render(
  <I18nRoot>
    <App />
  </I18nRoot>,
);
