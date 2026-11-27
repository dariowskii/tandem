# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Chiunque usi LinkedIn per lavoro e voglia esserci con costanza senza passarci ore: professionisti, founder, tecnici, persone di sales e marketing. L'obiettivo è una distribuzione pubblica, quindi sia singoli che team.

La situazione tipica: l'utente scorre il feed nei ritagli di tempo. Riconosce al volo i post che contano (un lead, un collega, un competitor, un tema caldo) e vuole capire subito come reagire. Vuole anche una bozza di commento che sembri scritta da lui.

## Product Purpose

Tandem è un'estensione browser (Chromium e Firefox) che affianca il feed di LinkedIn. In ordine:
1. raccoglie i post che l'utente legge;
2. su richiesta, o in automatico, li fa analizzare da un modello AI scelto dall'utente;
3. propone per ogni post una tra queste azioni: un commento (con bozza), una ricondivisione (con frase) o una reazione (con il tipo).

Il successo si vede in tre cose:
- l'utente interagisce di più e meglio, con meno tempo speso;
- le proposte diventano via via più "sue", cioè accettate senza modifiche;
- l'account non corre rischi.

## Positioning

Non è un bot di automazione. Tandem non pubblica né reagisce mai al posto dell'utente: suggerisce, e l'utente decide e pubblica. Inoltre impara la voce dell'utente da ciò che fa davvero:
- le risposte che scrive o modifica;
- le reazioni che lascia;
- le valutazioni nell'allenamento a swipe.

Tutto resta in locale nel suo browser.

## Operating Context

- **Dove vive:** un side panel accanto al feed di LinkedIn (sidebar su Firefox), una pagina di impostazioni e piccoli badge sulle card dei post. Una guida con freccia indica i pulsanti di LinkedIn da usare.
- **Flusso:**
  - si scorre e i post vengono raccolti;
  - nella tab Raccolti si rivedono e si scelgono quelli da analizzare;
  - le proposte arrivano nel pannello e in pagina;
  - "Copia e apri" porta il testo nel box commento di LinkedIn;
  - si pubblica a mano.
- **Provider AI scelti dall'utente:** API key Anthropic, OpenAI, Gemini, OpenRouter, endpoint locali compatibili (Ollama) oppure la CLI Claude Code installata, tramite native messaging.
- **Uso:** sessioni brevi e frequenti, spesso con il pannello largo 320–400px.

## Capabilities and Constraints

- Estrazione dal feed SDUI di LinkedIn, che cambia spesso: se i post non vengono più riconosciuti, un picker visuale ricalcola i selettori.
- Raccolta manuale per default, per non consumare richieste senza volerlo; analisi automatica attivabile.
- Relazioni configurabili nel profilo (colleghi, competitor, lead, persone da seguire), che cambiano la strategia di ingaggio.
- Memoria personale in IndexedDB: risposte e reazioni con il contesto del post, pesate per origine. Ciò che l'utente scrive o sceglie vale più delle bozze AI.
- Esempi per post nel prompt, modello di preferenze locale, profilo "Tu", allenamento a swipe; RAG locale opzionale.
- Vincoli LinkedIn: le estensioni che automatizzano o modificano la pagina sono vietate. Il prodotto lo riduce al minimo: lettura del DOM già renderizzato, nessuna azione automatica, badge disattivabili, auto-scroll opt-in e limitato.
- Abbonamenti consumer (Claude Pro/Max, ChatGPT) non utilizzabili via OAuth in prodotti di terze parti: si usano API key o la CLI locale.

## Brand Commitments

- **Nome:** Tandem.
- **Logo:** due fumetti in tandem su un quadrato indaco (`assets/logo.svg`): dietro quello ambra (il suggerimento dell'AI), davanti quello bianco (l'utente, che guida). Resta distinto da LinkedIn, per non sembrare un prodotto ufficiale.
- **Interfaccia:** riprende il linguaggio visivo di LinkedIn (blu, grigi caldi, card bianche, pulsanti a pillola) per dare continuità con il feed. È una scelta esplicita dell'utente.
- **Lingua dell'interfaccia:** italiano.

## Evidence on Hand

- Nessuna testimonianza, cliente, metrica o case study reale: non vanno inventati.
- Le fixture di test e i dati delle anteprime (`tests/fixtures/`, `dev/panel-preview/seed.ts`) sono finti e non vanno presentati come reali.

## Product Principles

1. **Non pubblica mai al posto tuo.** Suggerire sì, agire no. Ogni azione su LinkedIn è un click dell'utente.
2. **I dati restano tuoi e locali.** Tutto in IndexedDB e `storage.local` nel browser. Escono solo verso il provider AI scelto, con la chiave dell'utente.
3. **Impara la tua voce.** Più usi Tandem, più le proposte ti somigliano. Le tue scelte pesano più delle bozze AI.
4. **Discreto su LinkedIn.** Impronta minima sulla pagina, rischio basso per l'account, nessuna automazione non richiesta.
5. **Trasparente sul perché.** Ogni proposta spiega il motivo (relazione, segnale lead, regole apprese) e l'utente può correggerla.

## Accessibility & Inclusion

Nessuno standard specifico richiesto finora. Pratiche in uso:
- navigazione da tastiera (Raccolti, allenamento);
- `prefers-reduced-motion` rispettato in tutte le animazioni;
- tema chiaro e scuro.
