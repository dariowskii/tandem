import '@/lib/i18n/all';
/**
 * Offscreen document (solo Chromium): calcola gli embedding con transformers.js
 * per conto del service worker, che non può eseguire WebAssembly di questo tipo.
 * Può usare solo runtime: l'avanzamento torna al background via messaggio.
 */
import { embedLocal } from '@/lib/memory/transformers';
import type { EmbedderRequest } from '@/lib/memory/embedders';

browser.runtime.onMessage.addListener((raw, sender, sendResponse) => {
  if (sender.id !== browser.runtime.id) return;
  const msg = raw as EmbedderRequest;
  if (msg?.target !== 'embedder') return;
  let lastSent = 0;
  void embedLocal(msg.model, msg.texts, msg.kind, (p) => {
    const now = Date.now();
    if (now - lastSent < 250 && p.loaded < p.total) return;
    lastSent = now;
    void browser.runtime.sendMessage({ type: 'embedder:progress', model: msg.model, loaded: p.loaded, total: p.total }).catch(() => {});
  }).then(
    (vectors) => sendResponse({ ok: true, vectors }),
    (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
  );
  return true;
});
