import { settingsItem } from '../settings';
import { setLanguage } from './index';

/** Allinea la lingua alle impostazioni e la tiene aggiornata (background, content script, pagine). */
export async function initI18n(): Promise<void> {
  try {
    setLanguage((await settingsItem.getValue()).uiLanguage);
  } catch {
    /* impostazioni non leggibili: resta la lingua del browser */
  }
  settingsItem.watch((s) => setLanguage(s?.uiLanguage));
}
