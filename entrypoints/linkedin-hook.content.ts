import { extractUrnPairs, PAGINATION_URL_RE, URN_EVENT } from '@/lib/linkedin/urn-map';

/**
 * Gira nel contesto della pagina (MAIN world) solo per leggere le risposte di
 * paginazione del feed e ricavare la coppia token → URN. Non modifica le
 * risposte, non fa richieste e passa al content script isolato solo le coppie.
 */
export default defineContentScript({
  matches: ['https://www.linkedin.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const originalFetch = window.fetch;
    window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
      const response = await originalFetch.apply(this, args);
      try {
        const input = args[0];
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (PAGINATION_URL_RE.test(url)) {
          void response
            .clone()
            .text()
            .then((text) => {
              const pairs = extractUrnPairs(text);
              if (pairs.length) {
                document.dispatchEvent(new CustomEvent(URN_EVENT, { detail: JSON.stringify(pairs) }));
              }
            })
            .catch(() => undefined);
        }
      } catch {
        /* mai interferire con la pagina */
      }
      return response;
    };
  },
});
