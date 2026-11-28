/**
 * Ollama (e altri server locali) rifiuta con 403 le richieste che hanno un
 * header Origin non autorizzato, e quello di un'estensione non lo è a meno di
 * impostare OLLAMA_ORIGINS (che sul Mac si perde a ogni riavvio). Una regola di
 * sessione toglie l'header Origin solo dalle richieste di Tandem verso
 * localhost: le richieste delle pagine web (che hanno una scheda) restano
 * intatte, quindi i siti non guadagnano nessun accesso ai server locali.
 */
export const LOCAL_ORIGIN_RULE_ID = 4201;

export function localOriginRule(): Browser.declarativeNetRequest.Rule {
  return {
    id: LOCAL_ORIGIN_RULE_ID,
    priority: 1,
    action: {
      type: 'modifyHeaders' as Browser.declarativeNetRequest.RuleActionType,
      requestHeaders: [{ header: 'origin', operation: 'remove' as Browser.declarativeNetRequest.HeaderOperation }],
    },
    condition: {
      requestDomains: ['localhost', '127.0.0.1'],
      // -1: richieste che non vengono da una scheda (service worker, pagina offscreen dell'estensione).
      tabIds: [-1],
      resourceTypes: ['xmlhttprequest', 'other'] as Browser.declarativeNetRequest.ResourceType[],
    },
  };
}

/** Registra (o rinnova) la regola; senza permesso o API (browser vecchi) non fa niente. */
export async function installLocalOriginRule(): Promise<boolean> {
  const dnr = (browser as unknown as { declarativeNetRequest?: typeof browser.declarativeNetRequest }).declarativeNetRequest;
  if (!dnr?.updateSessionRules) return false;
  try {
    await dnr.updateSessionRules({ removeRuleIds: [LOCAL_ORIGIN_RULE_ID], addRules: [localOriginRule()] });
    return true;
  } catch {
    return false;
  }
}
