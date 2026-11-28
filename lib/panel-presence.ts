import { storage } from 'wxt/utils/storage';

/** Porta aperta dal pannello laterale finché resta aperto. */
export const PANEL_PORT = 'tandem-panel';

/** Pannelli Tandem aperti adesso (tenuto dal background, letto dalle pagine di LinkedIn). */
export const panelsOpenItem = storage.defineItem<number>('local:panelsOpen', { fallback: 0 });

/**
 * Pannello laterale: annuncia la sua presenza al background con una porta.
 * Se il service worker riparte la porta cade: ci si riconnette.
 */
export function announcePanel(): void {
  const connect = () => {
    try {
      const port = browser.runtime.connect({ name: PANEL_PORT });
      port.onDisconnect.addListener(() => window.setTimeout(connect, 400));
    } catch {
      window.setTimeout(connect, 2000);
    }
  };
  connect();
}

/** Background: conta i pannelli aperti. Al riavvio si riparte da zero, i pannelli si riconnettono. */
export function trackPanels(): void {
  let open = 0;
  void panelsOpenItem.setValue(0);
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== PANEL_PORT) return;
    open++;
    void panelsOpenItem.setValue(open);
    port.onDisconnect.addListener(() => {
      open = Math.max(0, open - 1);
      void panelsOpenItem.setValue(open);
    });
  });
}
