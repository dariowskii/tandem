/** API dell'estensione simulate: quanto basta per far girare il side panel in una pagina normale. */
const noopEvent = { addListener() {}, removeListener() {} };
const log = (...a: unknown[]) => console.log('[browser]', ...a);

export const browserStub = {
  runtime: {
    id: 'preview',
    sendMessage: async (m: unknown) => log('sendMessage', m),
    openOptionsPage: async () => log('openOptionsPage'),
    getURL: (p: string) => p,
    onMessage: noopEvent,
  },
  tabs: {
    query: async () => [{ id: 1, url: new URLSearchParams(location.search).get('tab') ?? 'https://www.linkedin.com/feed/' }],
    create: async (o: unknown) => log('tabs.create', o),
    update: async (o: unknown) => log('tabs.update', o),
    sendMessage: async (_id: number, m: unknown) => {
      log('tabs.sendMessage', m);
      return { ok: true };
    },
    onActivated: noopEvent,
    onUpdated: noopEvent,
  },
  windows: { onFocusChanged: noopEvent },
  permissions: { request: async () => true, contains: async () => true },
};
