<p align="center">
  <img src="assets/readme-banner.svg" alt="Tandem: il tuo copilota per LinkedIn. Suggerisce, pubblichi tu." width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Italiano</strong>
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licenza MIT" src="https://img.shields.io/badge/licenza-MIT-F59E0B?style=flat-square"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-4338CA?style=flat-square&logo=googlechrome&logoColor=white">
  <img alt="Chromium e Firefox" src="https://img.shields.io/badge/browser-Chromium%20%7C%20Firefox%20128%2B-0A66C2?style=flat-square&logo=firefoxbrowser&logoColor=white">
  <img alt="Pubblica mai al posto tuo" src="https://img.shields.io/badge/pubblica%20per%20te-mai-01754F?style=flat-square">
  <img alt="Dati in locale" src="https://img.shields.io/badge/dati-in%20locale-01754F?style=flat-square">
</p>

---

Estensione browser che legge i post del feed LinkedIn mentre scorri, li fa valutare a un modello AI in base a un profilo di interessi (personale o aziendale) e propone per ognuno un'azione:

- **Commenta**, con una bozza di commento
- **Ricondividi**, con una frase di accompagnamento
- **Reagisci**, con il tipo di reazione suggerito

Tandem **non pubblica mai niente**. Le proposte compaiono nel pannello laterale, dove puoi modificarle, copiarle e aprire il post. Pubblichi tu.

Pensato per Chrome, Edge, Brave, Arc, Dia (Chromium) e Firefox 128+, da un unico codebase [WXT](https://wxt.dev). Vedi [cosa è stato provato](#cosa-è-stato-provato).

## Cosa è stato provato

Tandem è giovane: tutto quello che segue si compila e passa i test automatici, ma solo alcune combinazioni sono state provate a mano su LinkedIn vero. Hai provato altro? [Apri una issue](https://github.com/dariowskii/tandem/issues) con cosa ha funzionato e cosa no.

✅ provato a mano · 🧪 si compila, non ancora provato

**Browser**

| Browser | macOS | Windows | Linux |
|---|:---:|:---:|:---:|
| Chrome | ✅ | 🧪 | 🧪 |
| Edge, Brave, Arc, Dia (Chromium) | 🧪 | 🧪 | 🧪 |
| Firefox 128+ | 🧪 | 🧪 | 🧪 |

**Provider AI**

| Provider | Stato |
|---|:---:|
| Claude Code (CLI locale, con `tandem-host`) | ✅ |
| API Anthropic | 🧪 |
| OpenAI / OpenRouter | 🧪 |
| Gemini | 🧪 |
| Ollama (in locale, compatibile OpenAI): analisi, consigli sui commenti, persona, sintesi AI, idee per i post, CV | ✅ |
| LM Studio (compatibile OpenAI) | 🧪 |

**Funzioni opzionali**

| Funzione | Stato |
|---|:---:|
| Ricerca semantica nel browser (transformers.js) | ✅ |
| Ricerca semantica con gli embedding di Ollama (EmbeddingGemma) | ✅ |
| Invio delle immagini dei post al modello | 🧪 |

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

1. Clicca l'icona di Tandem per aprire il pannello, poi l'ingranaggio per le impostazioni.
2. **Provider AI**: inserisci la API key e il modello, poi premi *Test connessione*. I provider supportati sono:
   - Anthropic (default `claude-opus-5-5`)
   - OpenAI
   - Gemini
   - OpenRouter
   - qualsiasi endpoint compatibile OpenAI (Ollama, LM Studio)
3. **Profili**: descrivi chi sei, i temi, l'obiettivo, il tono, la lingua e cosa evitare. Puoi avere più profili, ad esempio uno personale e uno aziendale.
4. Apri `linkedin.com/feed` e scorri. I post vengono **raccolti** nella tab *Raccolti*.
5. Scorri i raccolti, anche da tastiera (J/K per muoverti, X seleziona, A analizza, D scarta), e manda all'analisi solo quelli che ti interessano. Il pannello mostra quante richieste costerà l'analisi.

Nel profilo, la sezione **Chi è chi** permette di indicare:
- la tua azienda e i colleghi;
- i competitor;
- i clienti ideali, per aziende, ruoli e settori;
- le persone da seguire.

I post vengono etichettati come *Collega*, *Competitor*, *Lead* o *Da seguire* in base a nome e headline dell'autore, già nei Raccolti e prima di qualsiasi richiesta, e puoi filtrarli. L'AI riceve l'etichetta e cambia strategia: sostiene i colleghi, non ricondivide i competitor e per i lead propone un commento di valore, senza tono commerciale, con il "segnale lead" che l'ha fatto ritenere tale.

Con l'interruttore **Analisi automatica** ogni post letto viene invece analizzato subito, a batch. È spento di default, per non consumare richieste senza volerlo.

### Ollama in locale

Avvia Ollama come al solito (l'app o `ollama serve`): non serve `OLLAMA_ORIGINS`. Tandem toglie l'header `Origin` dalle sue richieste verso `localhost` (solo quelle: le richieste delle pagine web restano intatte), così Ollama non risponde *403*.

In Tandem scegli *Locale / compatibile*, con base URL `http://localhost:11434/v1` e il nome del modello. Per la ricerca semantica con Ollama scarica un modello di embedding (ad esempio `ollama pull embeddinggemma`, multilingue, o `nomic-embed-text`) e sceglilo in *Impostazioni → Memoria*.

### Claude Code (CLI locale)

Da febbraio 2026 Anthropic vieta di usare i token OAuth degli abbonamenti Free/Pro/Max in prodotti di terze parti, quindi l'estensione non offre un "login con Claude". In alternativa, il provider **Claude Code (locale)** usa la CLI `claude` già installata e autenticata su questo computer, tramite un native messaging host.

```bash
npx tandem-host@latest install     # registra l'host per Chrome, Chromium, Edge, Brave, Arc, Dia e Firefox
npx tandem-host status             # mostra dove è registrato
npx tandem-host uninstall          # lo rimuove
```

L'host è pubblicato su npm come [`tandem-host`](native-host/README.md) (sorgente in [`native-host/`](native-host)) e richiede Node.js 18+. Da un clone del repository puoi usare anche `npm run install-host`. Poi riavvia il browser. In *Impostazioni → Provider AI* scegli *Claude Code (locale)*, premi *Verifica installazione* e concedi il permesso "native messaging".

- L'host ([`native-host/host.mjs`](native-host/host.mjs)) lancia `claude -p` così:
  - con `--tools ""`, `--restricted` e `--strict-mcp-config`, quindi senza comandi, file, web né MCP;
  - ignorando le impostazioni e gli hook utente;
  - in una cartella temporanea vuota, con il prompt passato via stdin.
- Solo l'estensione con ID `lnlhdfmlcephkieibpkahdkpnfhlgkec` (fisso grazie alla `key` nel manifest) o `tandem@local` (Firefox) può avviarlo.
- È solo per uso personale e a tuo rischio: l'uso headless consuma il credito programmatico dell'abbonamento, e non è chiaro se le regole di Anthropic consentano un wrapper come questo. È anche più lento delle API.

## Come funziona

```
linkedin-hook (MAIN world)   legge le risposte di paginazione del feed → coppie token↔URN
linkedin (content script)    osserva le card visibili, estrae autore/testo/link, auto-scroll opt-in
background                   dedupe (IndexedDB), filtri, coda persistente, batch verso il provider
embedder (offscreen)         solo Chromium: embedding locali con transformers.js per la ricerca semantica
sidepanel / options          Tu, Raccolti, Proposte, Allena, Storico; profili, provider, memoria, export
```

- **Link ai post.** Il nuovo feed SDUI di LinkedIn non espone l'URN dei post nel DOM. Lo script `linkedin-hook` gira nel contesto della pagina e legge, senza modificarle, le risposte di `/flagship-web/rsc-action/actions/pagination` e gli script inline del primo caricamento, da cui ricava il collegamento tra card e URN. Il parsing è in [`lib/linkedin/urn-map.ts`](lib/linkedin/urn-map.ts). Se l'URN non si trova, "Cerca post" apre una ricerca LinkedIn sulle prime parole del post.
- **Selettori DOM.** Stanno tutti in [`entrypoints/linkedin.content/selectors.ts`](entrypoints/linkedin.content/selectors.ts). Se LinkedIn cambia markup, si aggiornano quel file e le fixture in `tests/fixtures/`.
- **Se LinkedIn cambia la pagina.** Il content script controlla ogni pochi secondi se riconosce ancora i post. Se non li riconosce più, il pannello mostra un avviso con il pulsante *Seleziona una card*. Il pulsante, raggiungibile anche dal mirino nell'header, apre un overlay sul feed in tre passi:
  1. clicchi un post (il riquadro si aggancia da solo alla card);
  2. confermi il testo;
  3. confermi l'autore.

  Tandem ricalcola i selettori, mostra quanti post riconosce con quelli nuovi e li salva. Per tornare ai selettori predefiniti vai in *Impostazioni → Privacy e dati*. Per provare l'overlay su un feed finto, lancia `npm run demo:picker` e servi `dev/picker-demo/`.
- **Badge in pagina.** Su ogni post catturato compare un badge animato, collegato all'id del post, che segue lo stato: *Raccolto*, *Analisi…* (bordo rotante), poi l'azione proposta con il punteggio e il colore della relazione (Lead, Collega, Competitor). Cliccandolo si apre un popover con la motivazione, il segnale lead, la bozza da copiare e, per i post raccolti, il pulsante *Analizza*. È un host con shadow root chiuso, inserito come primo figlio della card: gli stili restano isolati e i click non arrivano a LinkedIn. Si disattiva in *Impostazioni → Privacy e dati*. Demo: `npm run demo:badges`.
- **Anello sull'avatar e toolbar delle relazioni.** I post agganciati hanno un anello attorno all'avatar dell'autore, colorato secondo la relazione; quando viene rilevato un segnale lead o una relazione mentre guardi, ne escono dei coriandoli. Passando sull'avatar compare una toolbar per segnarlo come lead, collega, competitor, da seguire o nessuna: le etichette sono salvate per URL del profilo e vincono sulle regole per nome e headline.
- **Consigli sui commenti.** I commenti mostrati sotto i post del feed hanno un pulsante *Che faccio?* accanto a *Rispondi*. Un clic chiede al provider se rispondere (con una bozza breve nel tuo stile), reagire (con quale reazione) o lasciar stare, con il motivo. *Copia e rispondi* copia la bozza e apre il box di risposta di LinkedIn; la risposta che ne nasce viene salvata come derivata dall'AI.
- **La pagina del tuo profilo.** Sul tuo profilo LinkedIn Tandem aggiunge una sezione, visibile solo a te, tra i follower e i pulsanti: numeri, grafico delle ultime 2 settimane, reazioni, temi, radar dello stile e un consiglio, più *Aggiorna sintesi*, *Importa profilo* (legge intestazione e pagine di dettaglio: esperienze, formazione, competenze, certificazioni…) e *Genera CV*. La pagina del CV lo scrive con il tuo provider dal profilo importato, nello stile scelto in *Impostazioni → Curriculum*, su un foglio A4 modificabile che salvi con *Salva PDF*.
- **Colonna destra di LinkedIn.** *Impostazioni → Privacy e dati* può nasconderla, con un'animazione, quando il pannello di Tandem è aperto (o sempre), così il feed torna largo.
- **Timeline della sessione.** *Impostazioni → Privacy e dati* si apre con le attività della sessione, a blocchi: post raccolti e scartati, ogni analisi (memoria o ricerca semantica con la ricerca fatta e gli esempi trovati, le risposte del modello), consigli sui commenti, persona, CV. Si copia o si scarica; il browser la azzera quando si chiude.
- **Ollama.** Funziona così com'è, senza `OLLAMA_ORIGINS`: una regola di sessione toglie l'header `Origin` solo dalle richieste di Tandem verso `localhost`. I campi del modello mostrano i modelli installati in Ollama (di chat per il provider, di embedding per la ricerca semantica) e avvisano se uno non è scaricato.
- **Immagini.** Delle immagini del post si leggono URL e testo alternativo, scartando avatar e loghi. Le descrizioni entrano sempre nel prompt. Con *Impostazioni → Provider AI → Analizza anche le immagini* si attiva anche l'invio delle immagini vere:
  - vengono scaricate da `media.licdn.com` (permesso richiesto all'attivazione);
  - sono ridotte a 1024 px in JPEG;
  - sono allegate alla richiesta (al massimo 1–4 per post e 8 per batch).

  Funziona con Anthropic, OpenAI/compatibili e Gemini. Gli endpoint locali che non accettano immagini ricevono di nuovo la richiesta solo con il testo. Claude Code (CLI) usa solo le descrizioni.
- **Coda.** La coda e il batch in volo sono salvati in `storage.local`: se il service worker viene terminato, il batch viene ripreso dopo 2 minuti. Rate limit ed errori di rete vanno in backoff esponenziale.
- **API key.** Le chiavi sono in un item separato di `storage.local` (mai `sync`) e le leggono solo il background e la pagina delle impostazioni. Il content script su linkedin.com non le legge mai.
- **Prompt injection.** I post sono trattati come dati non fidati: vanno dentro tag delimitati, con tag annidati neutralizzati. L'output è validato con zod e mostrato solo come testo. In ogni caso nessuna azione è automatica.

## Memoria personale

Tandem impara dal tuo modo di interagire. Tutto resta in IndexedDB, in questo browser.

- **Cosa ricorda.** Ricorda le interazioni, ognuna con il contesto del post (autore, relazione, temi, sentiment, estratto):
  - le risposte che copi, pubblichi o salvi come esempio;
  - le reazioni che lasci su LinkedIn (rilevate in sola lettura dal click su *Consiglia* o dal menu delle reazioni);
  - le valutazioni nell'allenamento.
- **Quanto pesa ogni interazione.** Ciò che scrivi o scegli tu vale più di una bozza AI usata così com'è:
  - salvata come esempio 3.0;
  - scritta da te 2.5;
  - bozza modificata 1.3–2.0;
  - bozza intatta 1.0.

  Le stelle moltiplicano il peso, le bozze bocciate non diventano mai esempi, e le interazioni vecchie pesano meno (tranne le tue e quelle da 4–5 stelle). Il codice è in [`lib/memory/score.ts`](lib/memory/score.ts).
- **Esempi per post.** Per ogni post da analizzare cerca le risposte passate più simili:
  - ricerca BM25 sul contesto del post;
  - MMR per evitare doppioni.

  Le risposte trovate entrano nel prompt dentro un blocco `<past_replies>` del post. Il numero si regola in *Impostazioni → Memoria*.
- **Allena.** Nella tab Allena valuti le proposte, e le varianti generate su richiesta, con uno swipe. Funziona così:
  - a destra «sì», poi da 1 a 5 stelle;
  - a sinistra «no»;
  - tastiera: ← → 1–5 S Esc.

  Un modello di preferenze locale (regressione logistica, [`lib/memory/preference.ts`](lib/memory/preference.ts)) ricava le regole di stile, ad esempio «Preferisci chiudere con una domanda». Le regole vanno nel prompt di sistema.
- **Commenti passati.** Tandem riconosce i commenti che hai già pubblicato e li propone per la memoria, sempre con il contesto del post. Li trova in due posti:
  - sotto i post del feed;
  - nella tua pagina *Attività → Commenti* (`linkedin.com/in/me/recent-activity/comments`), man mano che scorri.

  Il tuo profilo si ricava dal link nella colonna laterale o dall'URL della pagina attività. I commenti si confermano nella tab *Tu*: quelli salvati contano come scritti da te, quelli non selezionati vengono ignorati. La chiave è l'URN del commento, e il testo è confrontato con quanto c'è già in memoria, quindi lo stesso commento non entra mai due volte.
- **Idee per un post.** Nel box *Crea post* di LinkedIn compare il pulsante *Idee*, accanto a *Pubblica*; la stessa funzione c'è nella tab *Tu*. Tandem propone 3 post ricavati da:
  - temi e tono del profilo e ritratto;
  - i tuoi commenti e le tue reazioni recenti;
  - i post più rilevanti visti nel feed;
  - un tema facoltativo che scrivi tu.

  Ogni idea ha il testo pronto, l'angolo, un'immagine da usare (descrizione e link *Cerca foto* su Unsplash) e il motivo. Nel testo i dettagli da completare restano segnaposto come `[numero]`. *Inserisci nel post* scrive il testo nel box; nel pannello c'è *Copia e scrivi*. Pubblichi sempre tu.
- **User persona.** In *Impostazioni → Profili* ogni profilo ha un documento Markdown su chi sei, cosa ti interessa e come scrivi. Entra in ogni analisi, variante e idea di post. Lo scrivi tu, parti da una bozza o chiedi all'AI una prima versione. Se lo permetti, l'AI lo rifinisce da sola al massimo una volta al giorno, quando ci sono almeno 10 interazioni nuove: tiene tutto quello che hai scritto e aggiunge solo ciò che la tua attività conferma. Ogni versione resta nella cronologia con un riassunto di cosa è cambiato, e puoi ripristinarla.
- **Tu.** È il tuo profilo, calcolato in locale:
  - impronta di stile su 5 assi;
  - mix delle reazioni con i colori ufficiali;
  - temi con trend su 4 settimane;
  - relazioni e sentiment dei post;
  - quota di proposte accettate, settimana per settimana.

  La *Sintesi AI* (un pulsante, oppure in automatico al massimo una volta al giorno se lo attivi) chiede al tuo provider un ritratto con regole e divieti. Il ritratto entra nel prompt di analisi.
- **Altri modi per insegnargli.** Nella tab *Allena*:
  - **Perché no?** Dopo un «no» tocchi i motivi (troppo lunga, troppo formale, generica, troppo commerciale…). I motivi che si ripetono diventano regole nel prompt.
  - **Correggila tu.** Riscrivi la proposta nella carta: la tua versione diventa un esempio da 5 stelle e l'originale un «no».
  - **A/B.** Scegli quale di due risposte allo stesso post scriveresti.
  - **Livelli e badge.** Punti per tutto ciò che insegna a Tandem, dieci livelli, dodici badge e un indice di *sintonia*.
- **Come scrivi.** In *Impostazioni → Profili* imposti il tono per ciascuna relazione (lead, colleghi, competitor, chi segui) e le frasi che usi o non usi mai. Entrano nei prompt dell'analisi e dei consigli sui commenti.
- **Com'è andata?** Nello *Storico* segni i commenti pubblicati come *ha avuto risposte*, *nuovo contatto o lead* o *nessun effetto*: ciò che funziona pesa di più negli esempi futuri e il modello lo sa.
- **Ricerca semantica (opzionale).** È spenta di default e si attiva in *Impostazioni → Memoria*. Affianca alla ricerca per parole quella per significato: 70% semantica, 30% BM25. I vettori sono quantizzati int8. Gli embedding si calcolano in due modi:
  - **nel browser**, con [transformers.js](https://huggingface.co/docs/transformers.js):
    - su Chromium in un documento offscreen, su Firefox nella pagina di background;
    - il modello (default `Xenova/multilingual-e5-small`, 118 MB quantizzato; non ancora confrontato con le alternative sull'italiano) si scarica da Hugging Face al primo uso e poi funziona offline;
    - il runtime ONNX (WASM, 14 MB) è incluso nel pacchetto, perché MV3 non permette codice remoto;
  - **con Ollama**, ad esempio `ollama pull nomic-embed-text`, usando il base URL del provider locale.

  Se il modello non è pronto, l'indice è incompleto o l'embedding non risponde entro 3 secondi, gli esempi si scelgono per parole e l'evento compare nella diagnostica.

## Rischi

LinkedIn vieta le estensioni che fanno scraping o automatizzano l'attività, e secondo la stampa rileva le estensioni installate. Tandem riduce l'esposizione:

- non chiama API di LinkedIn
- modifica la pagina solo con i badge (disattivabili) e con l'overlay del picker
- non clicca nulla
- di default è passivo

Restano comunque due punti sensibili, che usi a tuo rischio:
- lo script MAIN-world, che legge le risposte del feed
- l'auto-scroll, che è opzionale e limitato

## Lingue

L'interfaccia è in italiano e in inglese. La lingua si sceglie in *Impostazioni → Lingua dell'interfaccia*; con *Come il browser* segue la lingua del browser e, se non è disponibile, usa l'inglese.

I testi stanno in `lib/i18n/locales/<lingua>/<area>.json`: `panel`, `trainer`, `profile`, `options`, `memory`, `content`, `errors`, `diagnostics`, `rules`, `common`. Per aggiungere una lingua:

1. Copia `lib/i18n/locales/en` in `lib/i18n/locales/<codice>`, ad esempio `de`.
2. Traduci i valori. Lascia invariati le chiavi e i segnaposto come `{count}` o `{name}`.
3. I plurali sono oggetti come `{ "one": "…", "other": "…" }`, con le categorie di `Intl.PluralRules` della lingua (`zero`, `one`, `two`, `few`, `many`, `other`).
4. In `meta.json` scrivi il nome della lingua nella lingua stessa.
5. Per descrizione e titolo nel manifest, aggiungi `public/_locales/<codice>/messages.json`.
6. Lancia `npm test`. Il test `tests/i18n.test.ts` controlla che chiavi e segnaposto coincidano con l'inglese e che ogni chiave usata nel codice esista.

Se manca una chiave si usa l'inglese, poi l'italiano.

## Anteprima dell'interfaccia

```bash
npm run preview:panel   # side panel con API simulate e dati finti, su http://localhost:5181
```

Scenari: `?scenario=main`, `setup`, `analyzing`, `error`, `broken`, `allena` (carte e serie), `tu` (profilo con sintesi AI), `tu-locale` (solo statistiche locali). Aggiungi `&tab=https://www.google.com/` per simulare una tab fuori dal feed, `&page=options#memory` per la pagina delle impostazioni, `&lang=en` o `&lang=it` per la lingua.

Il linguaggio visivo è descritto in [`DESIGN.md`](DESIGN.md), il prodotto in [`PRODUCT.md`](PRODUCT.md).

## Test

```bash
npm test          # estrattore, schema/prompt, coda, memoria (pesi, BM25, preferenze, profilo, indice vettoriale)
npm run compile   # type-check
```

## Licenza

[MIT](LICENSE) © 2026 dariowskii. Tandem non è affiliato, approvato o sponsorizzato da LinkedIn.
