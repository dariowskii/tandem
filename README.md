# Interactor

Estensione browser che legge i post del feed LinkedIn mentre scorri, li fa valutare a un modello AI in base a un profilo di interessi (personale o aziendale) e propone per ognuno un'azione:

- **Commenta**, con una bozza di commento
- **Ricondividi**, con una frase di accompagnamento
- **Reagisci**, con il tipo di reazione suggerito

Interactor **non pubblica mai niente**. Le proposte compaiono nel pannello laterale, dove puoi modificarle, copiarle e aprire il post. Pubblichi tu.

Browser supportati: Chrome, Edge, Brave, Arc, Dia (Chromium) e Firefox 128+, da un unico codebase [WXT](https://wxt.dev).

## Installazione

```bash
npm install
npm run build            # Chromium → .output/chrome-mv3
npm run build:firefox    # Firefox  → .output/firefox-mv3
```

- **Chromium (Chrome, Dia, Edge…)**: apri `chrome://extensions`, attiva la *Modalità sviluppatore*, poi *Carica estensione non pacchettizzata* e scegli `.output/chrome-mv3`.
- **Firefox**: apri `about:debugging#/runtime/this-firefox`, poi *Carica componente aggiuntivo temporaneo* e scegli `.output/firefox-mv3/manifest.json`. Al primo avvio concedi i permessi dalla pagina delle impostazioni.

Per distribuire lo zip al team: `npm run zip` / `npm run zip:firefox`.

Sviluppo con hot reload: `npm run dev` (Chromium) o `npm run dev:firefox`.

## Configurazione

1. Clicca l'icona di Interactor per aprire il pannello, poi l'ingranaggio per le impostazioni.
2. **Provider AI**: inserisci la API key e il modello, poi premi *Test connessione*. I provider supportati sono:
   - Anthropic (default `claude-opus-5-5`)
   - OpenAI
   - Gemini
   - OpenRouter
   - qualsiasi endpoint compatibile OpenAI (Ollama, LM Studio)
3. **Profili**: descrivi chi sei, i temi, l'obiettivo, il tono, la lingua e cosa evitare. Puoi avere più profili, ad esempio uno personale e uno aziendale.
4. Apri `linkedin.com/feed` e scorri. I post rimasti visibili almeno un secondo vengono **raccolti** nella tab *Raccolti*.
5. Scorri i raccolti, anche da tastiera (J/K per muoverti, X seleziona, A analizza, D scarta), e manda all'analisi solo quelli che ti interessano. Il pannello mostra quante richieste costerà l'analisi.

Nel profilo, la sezione **Chi è chi** permette di indicare:
- la tua azienda e i colleghi;
- i competitor;
- i clienti ideali, per aziende, ruoli e settori;
- le persone da seguire.

I post vengono etichettati come *Collega*, *Competitor*, *Lead* o *Da seguire* in base a nome e headline dell'autore, già nei Raccolti e prima di qualsiasi richiesta, e puoi filtrarli. L'AI riceve l'etichetta e cambia strategia: sostiene i colleghi, non ricondivide i competitor e per i lead propone un commento di valore, senza tono commerciale, con il "segnale lead" che l'ha fatto ritenere tale.

Con l'interruttore **Analisi automatica** ogni post letto viene invece analizzato subito, a batch. È spento di default, per non consumare richieste senza volerlo.

### Ollama in locale

```bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*" ollama serve
```

In Interactor scegli *Locale / compatibile*, con base URL `http://localhost:11434/v1` e il nome del modello.

### Claude Code (CLI locale)

Da febbraio 2026 Anthropic vieta di usare i token OAuth degli abbonamenti Free/Pro/Max in prodotti di terze parti, quindi l'estensione non offre un "login con Claude". In alternativa, il provider **Claude Code (locale)** usa la CLI `claude` già installata e autenticata su questo computer, tramite un native messaging host.

```bash
npm run install-host      # registra l'host per Chrome, Chromium, Edge, Brave, Arc, Dia e Firefox
npm run uninstall-host    # lo rimuove
```

Poi riavvia il browser. In *Impostazioni → Provider AI* scegli *Claude Code (locale)*, premi *Test connessione* e concedi il permesso "native messaging".

- L'host ([`native-host/host.mjs`](native-host/host.mjs)) lancia `claude -p` così:
  - con `--tools ""`, `--restricted` e `--strict-mcp-config`, quindi senza comandi, file, web né MCP;
  - ignorando le impostazioni e gli hook utente;
  - in una cartella temporanea vuota, con il prompt passato via stdin.
- Solo l'estensione con ID `lnlhdfmlcephkieibpkahdkpnfhlgkec` (fisso grazie alla `key` nel manifest) o `interactor@local` (Firefox) può avviarlo.
- È solo per uso personale e a tuo rischio: l'uso headless consuma il credito programmatico dell'abbonamento, e non è chiaro se le regole di Anthropic consentano un wrapper come questo. È anche più lento delle API.

## Come funziona

```
linkedin-hook (MAIN world)   legge le risposte di paginazione del feed → coppie token↔URN
linkedin (content script)    osserva le card visibili, estrae autore/testo/link, auto-scroll opt-in
background                   dedupe (IndexedDB), filtri, coda persistente, batch verso il provider
sidepanel / options          proposte, profili, provider, export CSV/JSON
```

- **Link ai post.** Il nuovo feed SDUI di LinkedIn non espone l'URN dei post nel DOM. Lo script `linkedin-hook` gira nel contesto della pagina e legge, senza modificarle, le risposte di `/flagship-web/rsc-action/actions/pagination` e gli script inline del primo caricamento, da cui ricava il collegamento tra card e URN. Il parsing è in [`lib/linkedin/urn-map.ts`](lib/linkedin/urn-map.ts). Se l'URN non si trova, "Cerca post" apre una ricerca LinkedIn sulle prime parole del post.
- **Selettori DOM.** Stanno tutti in [`entrypoints/linkedin.content/selectors.ts`](entrypoints/linkedin.content/selectors.ts). Se LinkedIn cambia markup, si aggiornano quel file e le fixture in `tests/fixtures/`.
- **Se LinkedIn cambia la pagina.** Il content script controlla ogni pochi secondi se riconosce ancora i post. Se non li riconosce più, il pannello mostra un avviso con il pulsante *Seleziona una card*. Il pulsante, raggiungibile anche dal mirino nell'header, apre un overlay sul feed in tre passi:
  1. clicchi un post (il riquadro si aggancia da solo alla card);
  2. confermi il testo;
  3. confermi l'autore.

  Interactor ricalcola i selettori, mostra quanti post riconosce con quelli nuovi e li salva. Per tornare ai selettori predefiniti vai in *Impostazioni → Privacy e dati*. Per provare l'overlay su un feed finto, lancia `npm run demo:picker` e servi `dev/picker-demo/`.
- **Badge in pagina.** Su ogni post catturato compare un badge animato, collegato all'id del post, che segue lo stato: *Raccolto*, *Analisi…* (bordo rotante), poi l'azione proposta con il punteggio e il colore della relazione (Lead, Collega, Competitor). Cliccandolo si apre un popover con la motivazione, il segnale lead, la bozza da copiare e, per i post raccolti, il pulsante *Analizza*. È un host con shadow root chiuso, inserito come primo figlio della card: gli stili restano isolati e i click non arrivano a LinkedIn. Si disattiva in *Impostazioni → Privacy e dati*. Demo: `npm run demo:badges`.
- **Coda.** La coda e il batch in volo sono salvati in `storage.local`: se il service worker viene terminato, il batch viene ripreso dopo 2 minuti. Rate limit ed errori di rete vanno in backoff esponenziale.
- **API key.** Le chiavi sono in un item separato di `storage.local` (mai `sync`) e le leggono solo il background e la pagina delle impostazioni. Il content script su linkedin.com non le legge mai.
- **Prompt injection.** I post sono trattati come dati non fidati: vanno dentro tag delimitati, con tag annidati neutralizzati. L'output è validato con zod e mostrato solo come testo. In ogni caso nessuna azione è automatica.

## Rischi

LinkedIn vieta le estensioni che fanno scraping o automatizzano l'attività, e secondo la stampa rileva le estensioni installate. Interactor riduce l'esposizione:

- non chiama API di LinkedIn
- modifica la pagina solo con i badge (disattivabili) e con l'overlay del picker
- non clicca nulla
- di default è passivo

Restano comunque due punti sensibili, che usi a tuo rischio:
- lo script MAIN-world, che legge le risposte del feed
- l'auto-scroll, che è opzionale e limitato

## Anteprima dell'interfaccia

```bash
npm run preview:panel   # side panel con API simulate e dati finti, su http://localhost:5181
```

Scenari: `?scenario=main`, `setup`, `analyzing`, `error`, `broken`. Aggiungi `&tab=https://www.google.com/` per simulare una tab fuori dal feed.

## Test

```bash
npm test          # estrattore su fixture, schema/prompt, coda persistente
npm run compile   # type-check
```
