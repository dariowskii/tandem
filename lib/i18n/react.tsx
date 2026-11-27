import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { getLanguage, onLanguageChange } from './index';
import { initI18n } from './setup';

let started: Promise<void> | null = null;

/**
 * Radice delle pagine React: aspetta la lingua scelta nelle impostazioni e
 * rimonta l'albero quando cambia, così ogni t() viene rivalutato.
 */
export function I18nRoot({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<string | null>(null);
  useEffect(() => {
    started ??= initI18n();
    void started.then(() => setLang(getLanguage()));
    return onLanguageChange(setLang);
  }, []);
  if (!lang) return null;
  return <Fragment key={lang}>{children}</Fragment>;
}
