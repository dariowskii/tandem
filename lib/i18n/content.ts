import { registerLocales } from './index';

/**
 * Solo i testi che servono nella pagina di LinkedIn (badge, bubble, sezione
 * del profilo, consigli sui commenti): il content script resta leggero.
 * Va importato per primo in entrypoints/linkedin.content/index.ts.
 */
registerLocales(import.meta.glob('./locales/*/{common,content,profile,meta}.json', { eager: true, import: 'default' }) as Record<string, unknown>);
