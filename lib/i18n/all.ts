import { registerLocales } from './index';

/** Tutti i testi: pannello, impostazioni, background, CV. Va importato per primo nell'ingresso. */
registerLocales(import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' }) as Record<string, unknown>);
