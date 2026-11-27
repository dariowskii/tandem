---
name: Tandem
description: Il collega che ti affianca nel feed di LinkedIn
colors:
  linkedin-blue: "#0a66c2"
  linkedin-blue-deep: "#004182"
  linkedin-blue-light: "#71b7fb"
  linkedin-blue-light-hover: "#a8d4ff"
  blue-wash: "#eef3f8"
  blue-tint: "#dce6f1"
  page-warm: "#f4f2ee"
  surface: "#ffffff"
  hairline: "#e0dfdc"
  text-primary: "#1b1f23"
  text-secondary: "#666666"
  text-muted: "#8c8c8c"
  confirm-green: "#01754f"
  alert-red: "#cc1016"
  alert-red-dark: "#f5987e"
  premium-gold: "#915907"
  dark-page: "#000000"
  dark-surface: "#1b1f23"
  dark-hairline: "#38434f"
  brand-indigo: "#4338ca"
  spark-amber: "#f59e0b"
  reaction-like: "#378fe9"
  reaction-celebrate: "#44712e"
  reaction-support: "#715e86"
  reaction-love: "#df704d"
  reaction-insightful: "#c37d16"
  reaction-funny: "#1a707e"
  reaction-funny-dark: "#7fd0dc"
typography:
  metric:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.25
  headline:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.3
  micro:
    fontFamily: "-apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  sm: "4px"
  input: "6px"
  md: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.linkedin-blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  button-primary-hover:
    backgroundColor: "{colors.linkedin-blue-deep}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.linkedin-blue}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  button-secondary-hover:
    backgroundColor: "{colors.blue-wash}"
    textColor: "{colors.linkedin-blue-deep}"
  chip-filter-active:
    backgroundColor: "{colors.confirm-green}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "12px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
---

# Design System: Tandem

## Overview

**North star: «Il collega al tuo fianco».** Tandem siede accanto al feed di LinkedIn e parla la sua stessa lingua visiva: blu, grigi caldi, card bianche, pillole. Deve sembrare parte di LinkedIn, non un'app incollata sopra. Fa un passo avanti solo quando serve.

Il carattere sta nella precisione: gerarchia chiara, stati leggibili e microcopy che spiega il perché. Le animazioni rumorose sono riservate ai momenti di feedback: le stelle nell'allenamento, le scintille su una proposta molto rilevante, il bordo che gira durante l'analisi.

Due superfici hanno più respiro espressivo pur restando sullo stesso sistema: **Tu**, il profilo dell'utente, e **Allena**, l'allenamento a swipe. Nel resto vince la quiete.

Il logo è indigo con due fumetti in tandem, quello ambra dell'AI dietro e quello bianco dell'utente davanti: il prodotto non deve sembrare un elemento ufficiale di LinkedIn.

## Colors

- **Blu LinkedIn (#0a66c2)**: azioni primarie, link, selezione, tab attiva. Al passaggio del mouse diventa #004182. Nel tema scuro #71b7fb, che al passaggio del mouse diventa #a8d4ff.
- **Grigi caldi**: pagina #f4f2ee, card #ffffff, filetti #e0dfdc. Testo #1b1f23, secondario #666666, suggerimenti #8c8c8c. Nel tema scuro pagina #000000, card #1b1f23, filetti #38434f.
- **Verde conferma (#01754f)**: conferme, filtro attivo, "Salvato", ricondivisioni, colleghi.
- **Rosso (#cc1016)**: errori e blocchi veri; nel tema scuro #f5987e. Le pause temporanee usano l'oro #915907, non il rosso.
- **Colori delle reazioni**: sono quelli ufficiali delle icone (Consiglia #378fe9, Celebra #44712e, Supporto #715e86, Amore #df704d, Interessante #c37d16, Divertente #1a707e). Ogni volta che una reazione compare, va con il suo colore.
- **Relazioni**: lead in blu tenue (#dce6f1 / #004182), collega in verde, competitor in arancio scuro, persone da seguire in viola. Tinta chiara di sfondo e testo scuro della stessa famiglia.
- **Marchio**: indigo #4338ca e ambra #f59e0b, solo nel logo.

## Typography

- **Font**: lo stack di sistema di LinkedIn (`-apple-system, system-ui, Segoe UI, Roboto…`). Nessun webfont.
- **Scala compatta**, pensata per un pannello di 320–400px:
  - titoli di card 14–16px semibold;
  - corpo 13px;
  - etichette e meta 11px, con grigio secondario o muted;
  - micro 10px semibold solo per badge di relazione e contatori sulle icone.
- **Numeri delle metriche**: 20px semibold, con `tabular-nums`.

## Layout

- **Pannello**: header bianco con logo, profilo e modello; poi stato, tab con icona ed etichetta corta, contenuto scorrevole su sfondo pagina, footer sottile.
- **Spaziatura** su base 4px: 8px tra i gruppi, 12px di padding nelle card, 16px tra le sezioni.
- **Larghezza**: tutto deve stare in 320px senza scroll orizzontale. Le etichette si troncano con ellissi, mai a capo nei chip.

## Elevation & Depth

Quasi piatto, come LinkedIn:
- le card hanno un filetto (`0 0 0 1px rgba(140,140,140,.2)`) e nessuna ombra a riposo;
- gli elementi flottanti in pagina (popover, guida, conferme) hanno un'ombra morbida (`0 4px 16px rgba(0,0,0,.16)`);
- al massimo due livelli flottanti alla volta.

## Shapes

- **Raggi**: card e popover 8px, input 6–8px, pulsanti e chip a pillola.
- **Elementi circolari**: avatar a iniziali e pulsanti di valutazione (✕ / ♥).

## Components

- **Pulsanti**:
  - primario: pillola blu piena, testo bianco semibold;
  - secondario: pillola contornata blu, che al passaggio del mouse prende un bordo di 2px e il fondo #eef3f8;
  - ghost: icona grigia tonda.
  - Un solo primario per vista.
- **Card proposta**:
  - autore con badge di relazione e barretta di rilevanza;
  - testo del post (anche ricondiviso, in un riquadro citato) e motivazione con lampadina;
  - eventuale segnale lead in un riquadro blu tenue;
  - bozza modificabile che si allarga col testo;
  - azioni: "Copia e apri" (primaria), poi copia, fatto e menu "…".
- **Chip filtro**: pillola contornata grigia; quella attiva è verde piena.
- **Badge in pagina**: chip a pillola nel colore dell'azione o della reazione. Gli stati discreti (raccolto, filtrato) mostrano solo l'icona e si allargano al passaggio del mouse; durante l'analisi gira un bordo con la cometa.
- **Guida con freccia**: card bianca LinkedIn, titolo 16px, passi numerati in grigio, pulsante primario più uno secondario, anello pulsante sul pulsante di LinkedIn.
- **Tu**: radar dell'impronta di stile su 5 assi, metriche, barra delle reazioni a colori ufficiali, chip dei temi pesate con trend, card "L'AI ha imparato che", sparkline della precisione.
- **Allena**:
  - pila di carte trascinabili con timbri SÌ/NO e rotazione proporzionale;
  - dopo il "sì", 5 stelle oro (#c37d16) con uno scatto per stella;
  - pulsanti tondi ✕ / ♥ e avanzamento sottile.

## Do's and Don'ts

- **Da fare:**
  - usare i colori ufficiali delle reazioni, il blu per l'azione, il verde per la conferma;
  - spiegare sempre il perché (motivazione, relazione, regola appresa);
  - rispettare `prefers-reduced-motion` e il tema scuro;
  - progettare a 320px.
- **Da non fare:**
  - gradienti decorativi;
  - ombre pesanti a riposo;
  - più di un pulsante primario per vista;
  - testo grigio chiaro su sfondi colorati;
  - emoji come icone di interfaccia (vanno bene solo le reazioni);
  - animazioni che si ripetono senza motivo;
  - imitare il logo di LinkedIn.
