import '@/lib/i18n/all';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/tailwind.css';
import App from './App';
import { I18nRoot } from '@/lib/i18n/react';
import { announcePanel } from '@/lib/panel-presence';

// Le pagine di LinkedIn sanno se il pannello è aperto (per nascondere la colonna destra, se richiesto).
announcePanel();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nRoot>
      <App />
    </I18nRoot>
  </StrictMode>,
);
