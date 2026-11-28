/**
 * Stili dei badge in pagina: tutti dentro lo shadow root, nessun CSS nella
 * pagina LinkedIn. Linguaggio visivo di LinkedIn (blu #0a66c2, card bianche
 * con bordo sottile, pulsanti a pillola, colori ufficiali delle reazioni)
 * per sembrare parte del feed.
 */
export const BADGE_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap {
  position: absolute; top: 6px; right: 96px; z-index: 3;
  font: 600 12px/1 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  --c: #0a66c2; --c-rgb: 10,102,194; --fg: #fff;
}
.pill {
  position: relative; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 4px;
  border: 0; border-radius: 999px; cursor: pointer; color: var(--fg); background: var(--c);
  box-shadow: 0 1px 2px rgba(0,0,0,.15), inset 0 0 0 1px rgba(255,255,255,.12);
  animation: enter .55s cubic-bezier(.34,1.56,.64,1) both;
  transition: background .35s ease, box-shadow .35s ease, transform .2s ease, opacity .3s ease, padding .4s cubic-bezier(.34,1.3,.64,1), gap .4s ease;
  white-space: nowrap; font: inherit;
}
.pill:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(var(--c-rgb), .35), inset 0 0 0 1px rgba(255,255,255,.2); }
.pill:active { transform: scale(.97); }
.mark { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.95); flex: none; }
.mark svg { width: 12px; height: 12px; }
.dot { width: 7px; height: 7px; border-radius: 50%; flex: none; box-shadow: 0 0 0 2px rgba(255,255,255,.85); }
.sig { width: 16px; height: 16px; flex: none; display: grid; place-items: center; border-radius: 50%; background: #fcf0d8; color: #915907; box-shadow: 0 0 0 2px rgba(255,255,255,.85); }
.sig svg { width: 11px; height: 11px; }
.score { padding: 2px 6px; margin-left: 2px; border-radius: 999px; background: rgba(255,255,255,.22); font-variant-numeric: tabular-nums; font-size: 11px; }
.label { display: inline-block; animation: swap .35s ease both; }

/* Post agganciato ma card non ancora in vista: badge nascosto e animazioni ferme, partono all'ingresso. */
.wrap.wait { visibility: hidden; }
.wrap.wait, .wrap.wait *, .wrap.wait *::before, .wrap.wait *::after { animation: none !important; }

/* Stati */
.s-collected { --c: #0a66c2; --c-rgb: 10,102,194; }
.s-collected::after { content: ''; position: absolute; inset: 0; border-radius: inherit; animation: ring 2.6s ease-out .3s infinite; pointer-events: none; }

/* Stati discreti (raccolto, filtrato): solo l'icona, si allargano al passaggio del mouse. */
.label, .dot { transition: max-width .4s cubic-bezier(.34,1.3,.64,1), opacity .25s ease, margin .4s cubic-bezier(.34,1.3,.64,1); }
.label { max-width: 160px; overflow: hidden; vertical-align: middle; }
.compact { padding: 0 4px; gap: 0; }
.compact .label, .compact .dot { max-width: 0; opacity: 0; margin: 0; }
.compact:hover, .compact:focus-visible { padding: 0 10px 0 4px; gap: 6px; }
.compact:hover .label, .compact:focus-visible .label { max-width: 160px; opacity: 1; }
.compact:hover .dot, .compact:focus-visible .dot { max-width: 7px; opacity: 1; }
.s-filtered.compact { opacity: .45; box-shadow: none; }
.s-filtered.compact:hover { opacity: 1; }
.s-pending {
  /* @property non funziona negli shadow root: il bordo gira ruotando uno pseudo-elemento. */
  --c: #004182; --c-rgb: 10,102,194;
  background: transparent; overflow: hidden; isolation: isolate;
  animation: enter .55s cubic-bezier(.34,1.56,.64,1) both, glow 2.4s ease-in-out infinite;
}
.s-pending::before {
  content: ''; position: absolute; left: 50%; top: 50%; width: 240px; height: 240px; margin: -120px 0 0 -120px; z-index: -2;
  background:
    conic-gradient(from 0deg, transparent 0 42%, rgba(10,102,194,.9) 60%, #378fe9 76%, #70b5f9 86%, #fff 90%, transparent 91%),
    conic-gradient(from 180deg, rgba(10,102,194,.35), rgba(112,181,249,.35), rgba(10,102,194,.35));
  animation: rot 1.5s linear infinite;
}
.s-pending::after {
  content: ''; position: absolute; inset: 2px; border-radius: inherit; z-index: -1;
  background: linear-gradient(135deg, #004182, #0a66c2);
}
.s-pending .label {
  background: linear-gradient(90deg, #b6cee8 0%, #ffffff 45%, #70b5f9 55%, #b6cee8 100%);
  background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: swap .35s ease both, shimmer 1.6s linear infinite;
}
.s-pending .mark { animation: breathe 1.5s ease-in-out infinite; }
/* In coda: niente cometa, solo tre puntini che aspettano il loro turno. */
.s-queued { --c: #004182; --c-rgb: 0,65,130; }
.s-queued .label { opacity: .9; }
/* Fasi dell'analisi: la cometa cambia colore per far capire che il lavoro procede. */
.ph-semantic::before {
  background:
    conic-gradient(from 0deg, transparent 0 42%, rgba(113,94,134,.9) 60%, #9a83b8 76%, #c4b0dc 86%, #fff 90%, transparent 91%),
    conic-gradient(from 180deg, rgba(113,94,134,.35), rgba(196,176,220,.35), rgba(113,94,134,.35));
}
.ph-semantic::after { background: linear-gradient(135deg, #4b3d5c, #715e86); }
.ph-images::before {
  background:
    conic-gradient(from 0deg, transparent 0 42%, rgba(26,112,126,.9) 60%, #2b97a8 76%, #7fd0dc 86%, #fff 90%, transparent 91%),
    conic-gradient(from 180deg, rgba(26,112,126,.35), rgba(127,208,220,.35), rgba(26,112,126,.35));
}
.ph-images::after { background: linear-gradient(135deg, #10505b, #1a707e); }
.ph-saving { animation: enter .55s cubic-bezier(.16,1,.3,1) both; }
.ph-saving::before { animation: none; background: #01754f; }
.ph-saving::after { background: linear-gradient(135deg, #015c3e, #01754f); }
.ph-saving .label { background: none; color: #fff; animation: swap .35s ease both; }

/* Glifi animati nel cerchio del badge */
.g { position: relative; display: block; width: 12px; height: 12px; }
.g b, .g s { position: absolute; display: block; text-decoration: none; }
.g-dots b { top: 4.5px; width: 3px; height: 3px; border-radius: 50%; background: #0a66c2; animation: dotwait 1.2s ease-in-out infinite; }
.g-dots b:nth-child(1) { left: 0; }
.g-dots b:nth-child(2) { left: 4.5px; animation-delay: .15s; }
.g-dots b:nth-child(3) { left: 9px; animation-delay: .3s; }
.g-cards b { left: 2.5px; top: 1.5px; width: 7px; height: 9px; border-radius: 1.5px; background: #fff; box-shadow: inset 0 0 0 1.4px var(--k); transform-origin: 50% 100%; }
.g-cards b:nth-child(1) { --k: #70b5f9; animation: fan1 1.4s cubic-bezier(.16,1,.3,1) infinite; }
.g-cards b:nth-child(2) { --k: #378fe9; animation: fan2 1.4s cubic-bezier(.16,1,.3,1) infinite; }
.g-cards b:nth-child(3) { --k: #0a66c2; animation: pick 1.4s cubic-bezier(.16,1,.3,1) infinite; }
.g-orbit s { left: 4.5px; top: 4.5px; width: 3px; height: 3px; border-radius: 50%; background: #715e86; }
.g-orbit b { left: 5px; top: 5px; width: 2px; height: 2px; border-radius: 50%; background: var(--k); animation: orbit var(--d) linear infinite; }
.g-orbit b:nth-child(1) { --k: #715e86; --d: 1.1s; --r: 5px; }
.g-orbit b:nth-child(2) { --k: #9a83b8; --d: 1.7s; --r: 3.5px; animation-direction: reverse; }
.g-orbit b:nth-child(3) { --k: #0a66c2; --d: 2.3s; --r: 6px; }
.g-image b { left: 0; top: 1.5px; width: 12px; height: 9px; border-radius: 2px; box-shadow: inset 0 0 0 1.4px #1a707e; overflow: hidden;
  background: linear-gradient(135deg, transparent 55%, #1a707e 55% 70%, transparent 70%) 0 2px / 12px 9px no-repeat, radial-gradient(circle at 3.5px 3.5px, #e7a33e 1.3px, transparent 1.6px); }
.g-image s { left: 0; width: 12px; height: 2px; border-radius: 1px; background: linear-gradient(90deg, transparent, #2b97a8, transparent); animation: scan 1.1s ease-in-out infinite; }
.g-check { width: 12px; height: 12px; }
.g-check path { stroke-dasharray: 14; stroke-dashoffset: 14; animation: draw .45s cubic-bezier(.16,1,.3,1) .1s forwards; }
.s-comment { --c: #0a66c2; --c-rgb: 10,102,194; }
.s-repost { --c: #01754f; --c-rgb: 1,117,79; }
/* Reazioni: i colori delle icone ufficiali di LinkedIn */
.s-react, .s-react.r-like { --c: #378fe9; --c-rgb: 55,143,233; }
.s-react.r-celebrate { --c: #44712e; --c-rgb: 68,113,46; }
.s-react.r-support { --c: #715e86; --c-rgb: 113,94,134; }
.s-react.r-love { --c: #df704d; --c-rgb: 223,112,77; }
.s-react.r-insightful { --c: #c37d16; --c-rgb: 195,125,22; }
.s-react.r-funny { --c: #1a707e; --c-rgb: 26,112,126; }
.s-skip, .s-filtered { --c: #666666; --c-rgb: 102,102,102; opacity: .55; }
.s-skip:hover, .s-filtered:hover { opacity: 1; }
.s-paused { --c: #915907; --c-rgb: 145,89,7; }
.s-error { --c: #cc1016; --c-rgb: 204,16,22; }
.s-done { --c: #01754f; --c-rgb: 1,117,79; opacity: .7; }
.s-dismissed { --c: #666666; --c-rgb: 102,102,102; opacity: .45; }
.bump { animation: bump .5s cubic-bezier(.34,1.56,.64,1); }

/* Scintille per i post molto rilevanti */
.burst { position: absolute; left: 13px; top: 13px; pointer-events: none; }
.burst i { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--k); animation: fly .9s cubic-bezier(.2,.7,.3,1) forwards; }

/* Badge compagni (dopo l'analisi), a sinistra della chip */
.wrap { display: flex; align-items: center; gap: 6px; }
.companions { display: flex; gap: 4px; align-items: center; }
.mini {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 999px;
  font: 600 11px/1 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif; white-space: nowrap;
  color: var(--mc); background: var(--mb); box-shadow: inset 0 0 0 1px var(--mr);
  animation: slidein .5s cubic-bezier(.34,1.56,.64,1) both; animation-delay: calc(var(--i, 0) * 90ms);
}
.mini.lead, .pb-chip.lead { --mc: #004182; --mb: #dce6f1; --mr: #b6cee8; }
.mini.colleague, .pb-chip.colleague { --mc: #01754f; --mb: #daebd1; --mr: #b4d8a6; }
.mini.competitor, .pb-chip.competitor { --mc: #b24020; --mb: #fce2ba; --mr: #f5c48a; }
.mini.watch, .pb-chip.watch { --mc: #715e86; --mb: #ece6f3; --mr: #d5cae3; }
.mini.signal { --mc: #915907; --mb: #fcf0d8; --mr: #f3d8a3; }
.mini.repost { --mc: rgba(0,0,0,.6); --mb: #fff; --mr: #d9d9d9; }
@media (prefers-color-scheme: dark) {
  .mini.lead, .pb-chip.lead { --mc: #71b7fb; --mb: rgba(113,183,251,.12); --mr: rgba(113,183,251,.35); }
  .mini.colleague, .pb-chip.colleague { --mc: #7fc15e; --mb: rgba(127,193,94,.12); --mr: rgba(127,193,94,.35); }
  .mini.competitor, .pb-chip.competitor { --mc: #f5987e; --mb: rgba(245,152,126,.12); --mr: rgba(245,152,126,.35); }
  .mini.watch, .pb-chip.watch { --mc: #c4b0dc; --mb: rgba(196,176,220,.12); --mr: rgba(196,176,220,.35); }
  .mini.signal { --mc: #e7a33e; --mb: rgba(231,163,62,.12); --mr: rgba(231,163,62,.35); }
  .mini.repost { --mc: rgba(255,255,255,.7); --mb: #1b1f23; --mr: #38434f; }
}

/* Guida con freccia verso il pulsante di LinkedIn */
.layer { position: absolute; left: 0; top: 0; width: 100%; height: 0; pointer-events: none; }
.target-ring {
  position: absolute; border-radius: 999px; pointer-events: none;
  box-shadow: 0 0 0 2px #0a66c2, 0 0 0 6px rgba(10,102,194,.2);
  animation: target 1.6s ease-in-out infinite, fadein .3s ease both;
}
.coach {
  position: absolute; width: 288px; padding: 14px 14px 12px; border-radius: 8px; pointer-events: auto;
  background: #fff; color: rgba(0,0,0,.9);
  box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 8px 24px rgba(0,0,0,.18);
  font: 400 14px/1.43 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  transform-origin: var(--ox, 24px) 100%; animation: coachin .55s cubic-bezier(.34,1.56,.64,1) both;
}
.coach.out { animation: coachout .25s ease forwards; }
.coach.below { transform-origin: var(--ox, 24px) 0; }
.coach.below::after { bottom: auto; top: -7px; box-shadow: -1px -1px 0 0 rgba(140,140,140,.25); }
.coach::after {
  content: ''; position: absolute; bottom: -7px; left: var(--ax, 24px); width: 14px; height: 14px; margin-left: -7px;
  background: #fff; transform: rotate(45deg); border-radius: 2px;
  box-shadow: 1px 1px 0 0 rgba(140,140,140,.25);
  animation: nudge 1.2s ease-in-out infinite;
}
.coach .head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.coach .emoji { font-size: 22px; line-height: 1; animation: wiggle 1.8s ease-in-out infinite; }
.coach .title { font-weight: 600; font-size: 16px; flex: 1; }
.coach .x { all: unset; cursor: pointer; color: rgba(0,0,0,.6); width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; font-size: 14px; }
.coach .x:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.coach ol { margin: 0 0 12px; padding-left: 20px; color: rgba(0,0,0,.6); font-size: 13px; }
.coach li { margin: 3px 0; }
.coach .actions { display: flex; justify-content: flex-end; gap: 8px; }
.coach .cbtn {
  all: unset; cursor: pointer; font-weight: 600; font-size: 14px; line-height: 20px; padding: 5px 16px; border-radius: 999px;
  color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; transition: background .15s ease, box-shadow .15s ease, transform .1s ease;
}
.coach .cbtn:hover { background: rgba(112,181,249,.1); box-shadow: inset 0 0 0 2px #004182; color: #004182; }
.coach .cbtn:active { transform: scale(.96); }
.coach .cbtn.primary { background: #0a66c2; color: #fff; box-shadow: none; }
.coach .cbtn.primary:hover { background: #004182; color: #fff; }
@media (prefers-color-scheme: dark) {
  .coach { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 8px 24px rgba(0,0,0,.6); }
  .coach::after { background: #1b1f23; box-shadow: 1px 1px 0 0 rgba(255,255,255,.12); }
  .coach.below::after { box-shadow: -1px -1px 0 0 rgba(255,255,255,.12); }
  .coach ol { color: rgba(255,255,255,.6); }
  .coach .x { color: rgba(255,255,255,.6); }
  .coach .x:hover { background: rgba(255,255,255,.08); color: #fff; }
  .coach .cbtn { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .coach .cbtn:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; background: rgba(113,183,251,.1); }
  .coach .cbtn.primary { background: #71b7fb; color: #000; }
  .coach .cbtn.primary:hover { background: #a8d4ff; color: #000; }
}

/* Pulsante "Salva come esempio" sul box commento di LinkedIn (pulsante secondario LinkedIn) */
.save {
  position: absolute; pointer-events: auto; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px 0 8px;
  border: 0; border-radius: 999px; cursor: pointer; white-space: nowrap;
  font: 600 13px/1 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  background: #fff; color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2, 0 2px 8px rgba(0,0,0,.12);
  animation: savein .5s cubic-bezier(.34,1.56,.64,1) both;
  transition: background .25s ease, color .25s ease, box-shadow .2s ease, transform .15s ease, opacity .25s ease;
}
.save:hover { background: #eef3f8; color: #004182; box-shadow: inset 0 0 0 2px #004182, 0 4px 12px rgba(0,0,0,.14); transform: translateY(-1px); }
.save:active { transform: scale(.96); }
.save .ico { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: #0a66c2; color: #fff; font-size: 10px; }
.save.saved { background: #01754f; color: #fff; box-shadow: 0 2px 8px rgba(1,117,79,.35); }
.save.saved .ico { background: rgba(255,255,255,.25); animation: bump .5s cubic-bezier(.34,1.56,.64,1); }
.save.out { animation: saveout .25s ease forwards; }
/* Accanto a «Commenta»: pulsante secondario di LinkedIn, con il colore del pulsante principale. */
.save.inline {
  --ok: #01754f;
  height: 32px; padding: 0 14px 0 10px; font-size: 14px; background: transparent; color: var(--acc, #0a66c2);
  box-shadow: inset 0 0 0 1px var(--acc, #0a66c2); animation: fadein .2s ease both;
}
.save.inline:hover { background: color-mix(in srgb, var(--acc, #0a66c2) 10%, transparent); color: var(--acc, #0a66c2); box-shadow: inset 0 0 0 2px var(--acc, #0a66c2); transform: none; }
.save.inline .ico { background: var(--acc, #0a66c2); color: var(--acc-text, #fff); }
.save.inline.saved { background: transparent; color: var(--ok); box-shadow: inset 0 0 0 1px var(--ok); }
.save.inline.saved .ico { background: var(--ok); color: #fff; }
.toast {
  position: absolute; pointer-events: none; display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 8px; white-space: nowrap;
  font: 600 13px/1 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  background: #fff; color: rgba(0,0,0,.9); box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 6px 18px rgba(0,0,0,.18);
  animation: savein .45s cubic-bezier(.34,1.56,.64,1) both, saveout .3s ease 2.2s forwards;
}
.toast::before { content: '✓'; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: #01754f; color: #fff; font-size: 11px; }
@media (prefers-color-scheme: dark) {
  .save { background: #1b1f23; color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb, 0 2px 8px rgba(0,0,0,.4); }
  .save:hover { background: #22282d; color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; }
  .save .ico { background: #71b7fb; color: #000; }
  .save.inline { --ok: #7fc15e; background: transparent; color: var(--acc, #71b7fb); box-shadow: inset 0 0 0 1px var(--acc, #71b7fb); }
  .save.inline:hover { background: color-mix(in srgb, var(--acc, #71b7fb) 12%, transparent); color: var(--acc, #71b7fb); box-shadow: inset 0 0 0 2px var(--acc, #71b7fb); }
  .save.inline .ico { background: var(--acc, #71b7fb); color: var(--acc-text, #000); }
  .save.inline.saved { color: var(--ok); box-shadow: inset 0 0 0 1px var(--ok); }
  .save.inline.saved .ico { background: var(--ok); color: #000; }
  .toast { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.5); }
}

/* Livello flottante fuori dalle card */
.float-root { position: fixed; inset: 0; pointer-events: none; }
.float-root > * { position: absolute; left: 0; top: 0; }

/* Popover (stile menu/card LinkedIn) */
.pop {
  position: absolute; width: 320px; max-width: calc(100vw - 16px); padding: 14px; border-radius: 8px; pointer-events: auto;
  background: #fff; color: rgba(0,0,0,.9);
  box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 4px 16px rgba(0,0,0,.16);
  font: 400 14px/1.43 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  transform-origin: var(--ar, 90%) 0; animation: pop .35s cubic-bezier(.34,1.56,.64,1) both; cursor: default; white-space: normal;
}
.pop.above { transform-origin: var(--ar, 90%) 100%; }
.pop::before {
  content: ''; position: absolute; top: -6px; left: var(--ar, 90%); width: 12px; height: 12px; margin-left: -6px;
  background: inherit; transform: rotate(45deg); border-radius: 2px; box-shadow: -1px -1px 0 0 rgba(140,140,140,.25);
}
.pop.above::before { top: auto; bottom: -6px; box-shadow: 1px 1px 0 0 rgba(140,140,140,.25); }
.pop.out { animation: coachout .2s ease forwards; }
.pop h4 { margin: 0 0 6px; font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.pop p { margin: 0 0 10px; color: rgba(0,0,0,.6); font-size: 13px; }
.tag { padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 600; }
.lead { background: #eef3f8; color: #004182; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; font-size: 13px; }
.draft { background: #f4f2ee; border-radius: 8px; padding: 10px; margin-bottom: 12px; color: rgba(0,0,0,.9); font-size: 13px; user-select: text; }
.row { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
/* Traduzione della bozza nella lingua del post */
.tr { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin: -6px 0 12px; font-size: 12px; color: rgba(0,0,0,.6); }
.tr-btn {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; font-weight: 600; color: #0a66c2; border-radius: 4px; padding: 2px 4px; margin-left: -4px;
}
.tr-btn:hover { background: rgba(112,181,249,.12); color: #004182; text-decoration: underline; }
.tr-btn:focus-visible { outline: 2px solid #0a66c2; outline-offset: 1px; }
.tr-btn[disabled] { cursor: progress; opacity: .7; }
.tr.err .tr-note { color: #cc1016; }
.draft.flash { animation: drafttr .6s ease; }
@keyframes drafttr { from { box-shadow: inset 0 0 0 2px rgba(10,102,194,.5); } to { box-shadow: inset 0 0 0 2px rgba(10,102,194,0); } }
.btn {
  font: 600 14px/20px -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif; padding: 5px 14px; border-radius: 999px; border: 0; cursor: pointer;
  background: transparent; color: rgba(0,0,0,.6); transition: background .15s ease, box-shadow .15s ease, color .15s ease;
}
.btn:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.btn.secondary { color: #0a66c2; box-shadow: inset 0 0 0 1px #0a66c2; }
.btn.secondary:hover { background: rgba(112,181,249,.1); color: #004182; box-shadow: inset 0 0 0 2px #004182; }
.btn.primary { background: #0a66c2; color: #fff; }
.btn.primary:hover { background: #004182; color: #fff; }
@media (prefers-color-scheme: dark) {
  .pop { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 4px 16px rgba(0,0,0,.6); }
  .pop p { color: rgba(255,255,255,.6); }
  .draft { background: #000; color: rgba(255,255,255,.9); }
  .tr { color: rgba(255,255,255,.6); }
  .tr-btn { color: #71b7fb; }
  .tr-btn:hover { color: #a8d4ff; background: rgba(113,183,251,.12); }
  .tr.err .tr-note { color: #f5987e; }
  .lead { background: rgba(113,183,251,.12); color: #a8d4ff; }
  .btn { color: rgba(255,255,255,.6); }
  .btn:hover { background: rgba(255,255,255,.08); color: #fff; }
  .btn.secondary { color: #71b7fb; box-shadow: inset 0 0 0 1px #71b7fb; }
  .btn.secondary:hover { color: #a8d4ff; box-shadow: inset 0 0 0 2px #a8d4ff; }
  .btn.primary { background: #71b7fb; color: #000; }
  .btn.primary:hover { background: #a8d4ff; }
}

@keyframes enter { from { opacity: 0; transform: translateY(-8px) scale(.6); } to { opacity: 1; transform: none; } }
@keyframes swap { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes ring { 0% { box-shadow: 0 0 0 0 rgba(var(--c-rgb), .5); } 70%, 100% { box-shadow: 0 0 0 10px rgba(var(--c-rgb), 0); } }
@keyframes rot { to { transform: rotate(360deg); } }
@keyframes glow {
  0%, 100% { box-shadow: 0 0 8px rgba(10,102,194,.4), 0 0 0 0 rgba(112,181,249,0); }
  50% { box-shadow: 0 0 16px rgba(112,181,249,.55), 0 0 0 3px rgba(112,181,249,.15); }
}
@keyframes shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
@keyframes breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(.86) rotate(-8deg); } }
@keyframes bump { 0% { transform: scale(1); } 40% { transform: scale(1.12); } 100% { transform: scale(1); } }
@keyframes fly { from { opacity: 1; transform: translate(0,0) scale(1); } to { opacity: 0; transform: translate(var(--x), var(--y)) scale(.3); } }
@keyframes savein { from { opacity: 0; transform: translateY(6px) scale(.7); } to { opacity: 1; transform: none; } }
@keyframes saveout { to { opacity: 0; transform: translateY(-4px) scale(.9); } }
@keyframes slidein { from { opacity: 0; transform: translateX(10px) scale(.7); } to { opacity: 1; transform: none; } }
@keyframes fadein { from { opacity: 0; } to { opacity: 1; } }
@keyframes target { 0%, 100% { box-shadow: 0 0 0 2px #0a66c2, 0 0 0 4px rgba(10,102,194,.25); } 50% { box-shadow: 0 0 0 2px #378fe9, 0 0 0 10px rgba(55,143,233,0); } }
@keyframes coachin { from { opacity: 0; transform: translateY(10px) scale(.85); } to { opacity: 1; transform: none; } }
@keyframes coachout { to { opacity: 0; transform: translateY(6px) scale(.92); } }
@keyframes nudge { 0%, 100% { transform: translateY(0) rotate(45deg); } 50% { transform: translateY(3px) rotate(45deg); } }
@keyframes wiggle { 0%, 100% { transform: rotate(0); } 15% { transform: rotate(-12deg) scale(1.1); } 30% { transform: rotate(10deg); } 45% { transform: rotate(0); } }
@keyframes pop { from { opacity: 0; transform: scale(.85) translateY(-6px); } to { opacity: 1; transform: none; } }
@keyframes dotwait { 0%, 70%, 100% { transform: none; opacity: .45; } 35% { transform: translateY(-2.5px); opacity: 1; } }
@keyframes fan1 { 0%, 100% { transform: rotate(-14deg) translateX(-1px); } 50% { transform: rotate(-22deg) translateX(-2px); } }
@keyframes fan2 { 0%, 100% { transform: rotate(10deg) translateX(1px); } 50% { transform: rotate(18deg) translateX(2px); } }
@keyframes pick { 0%, 20% { transform: none; } 45% { transform: translateY(-3px) scale(1.06); } 70%, 100% { transform: none; } }
@keyframes orbit { from { transform: rotate(0) translateX(var(--r)); } to { transform: rotate(360deg) translateX(var(--r)); } }
@keyframes scan { 0% { top: 1px; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { top: 9.5px; opacity: 0; } }
@keyframes draw { to { stroke-dashoffset: 0; } }
/* Anello sull'avatar dell'autore: post agganciato, colore = relazione (spazio tra anello e foto per non confondersi con le cornici di LinkedIn) */
.av-ring {
  position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; z-index: 1;
  border: 2px solid var(--rc); --rc: #4338ca;
  opacity: 0; transform: scale(.8);
  transition: border-color .35s ease, opacity .3s ease, transform .5s cubic-bezier(.34,1.56,.64,1);
}
.av-ring.on { opacity: .9; transform: none; }
.av-ring.rel-lead { --rc: #0a66c2; }
.av-ring.rel-colleague { --rc: #01754f; }
.av-ring.rel-competitor { --rc: #b24020; }
.av-ring.rel-watch { --rc: #715e86; }
.av-ring.manual.on { opacity: 1; }

/* Coriandoli dal bordo dell'anello quando arriva un segnale */
.av-burst { position: absolute; pointer-events: none; z-index: 2; }
.av-burst .cf {
  position: absolute; left: var(--x); top: var(--y); width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: var(--c);
  opacity: 0;
  /* Movimento veloce che rallenta; dissolvenza a parte, lineare: le particelle restano visibili finché si allontanano. */
  animation: cfMove .9s cubic-bezier(.16,1,.3,1) var(--d) forwards, cfFade .9s linear var(--d) forwards;
}
.av-burst .cf.rect { width: 4px; height: 8px; margin: -4px 0 0 -2px; border-radius: 1px; }
.av-ring.pulse { animation: ringPulse .6s cubic-bezier(.34,1.56,.64,1); }
@keyframes cfMove { from { transform: translate(0, 0) rotate(0) scale(.5); } to { transform: translate(var(--dx), var(--dy)) rotate(var(--r)) scale(1); } }
@keyframes cfFade { 0% { opacity: 0; } 10% { opacity: 1; } 55% { opacity: 1; } 100% { opacity: 0; } }
@keyframes ringPulse { 0% { transform: scale(1); } 40% { transform: scale(1.09); } 100% { transform: scale(1); } }

/* Toolbar della relazione, sopra l'avatar */
.pbar {
  pointer-events: auto; display: flex; flex-direction: column; gap: 8px; padding: 8px 8px 8px; border-radius: 12px;
  background: #fff; color: rgba(0,0,0,.9);
  font: 400 12px/1.25 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 6px 20px rgba(0,0,0,.16);
  transform-origin: 24px 100%; animation: pbin .2s cubic-bezier(.16,1,.3,1) both;
}
.pbar.below { transform-origin: 24px 0; }
.pbar.out { animation: pbout .14s ease forwards; }
.pb-head { display: flex; align-items: center; gap: 6px; padding: 0 2px; min-width: 0; }
.pb-mark { width: 18px; height: 18px; flex: none; display: grid; place-items: center; border-radius: 50%; background: #eef0fb; }
.pb-mark svg { width: 13px; height: 13px; }
.pb-name { font-weight: 600; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pb-hint { color: rgba(0,0,0,.6); white-space: nowrap; }
.pb-chips { display: flex; gap: 4px; }
.pb-chip {
  all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; border-radius: 999px;
  font-weight: 600; font-size: 12px; white-space: nowrap; color: rgba(0,0,0,.75); box-shadow: inset 0 0 0 1px rgba(0,0,0,.15);
  transition: background .15s ease, box-shadow .15s ease, color .15s ease, transform .1s ease;
}
.pb-chip i { width: 7px; height: 7px; border-radius: 50%; background: var(--mc); flex: none; }
.pb-chip:hover { background: var(--mb); color: var(--mc); box-shadow: inset 0 0 0 1px var(--mr); }
.pb-chip[aria-pressed="true"] { background: var(--mb); color: var(--mc); box-shadow: inset 0 0 0 1.5px var(--mc); }
.pb-chip.auto[aria-pressed="true"] { box-shadow: none; outline: 1.5px dashed var(--mc); outline-offset: -1.5px; }
.pb-chip:active { transform: scale(.95); }
.pb-chip:focus-visible { outline: 2px solid #0a66c2; outline-offset: 2px; }
.pb-chip.pop { animation: chippop .4s cubic-bezier(.34,1.56,.64,1); }
.pb-chip.none { --mc: rgba(0,0,0,.6); --mb: rgba(0,0,0,.06); --mr: rgba(0,0,0,.2); }
.pb-chip.none i { background: transparent; box-shadow: inset 0 0 0 1.5px currentColor; }
@keyframes pbin { from { opacity: 0; transform: translateY(4px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes pbout { to { opacity: 0; transform: translateY(3px) scale(.97); } }
@keyframes chippop { 0% { transform: scale(.9); } 60% { transform: scale(1.06); } 100% { transform: none; } }
@media (prefers-color-scheme: dark) {
  .av-ring { --rc: #a5b4fc; }
  .av-ring.rel-lead { --rc: #71b7fb; }
  .av-ring.rel-colleague { --rc: #7fc15e; }
  .av-ring.rel-competitor { --rc: #f5987e; }
  .av-ring.rel-watch { --rc: #c4b0dc; }
  .pbar { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 6px 20px rgba(0,0,0,.55); }
  .pb-mark { background: rgba(255,255,255,.92); }
  .pb-hint { color: rgba(255,255,255,.6); }
  .pb-chip:not([aria-pressed="true"]):not(:hover) { color: rgba(255,255,255,.8); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
  .pb-chip.none { --mc: rgba(255,255,255,.7); --mb: rgba(255,255,255,.08); --mr: rgba(255,255,255,.25); }
}
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;

/** Logo in miniatura per il badge. */
export const MARK_SVG = `<svg viewBox="0 0 128 128" aria-hidden="true"><path d="M62 24h28c8.3 0 15 6.7 15 15v12c0 8.3-6.7 15-15 15h-2v12L76 66H62c-8.3 0-15-6.7-15-15V39c0-8.3 6.7-15 15-15z" fill="#F59E0B"/><path d="M38 50h32c8.8 0 16 7.2 16 16v10c0 8.8-7.2 16-16 16H50L34 105V91.4C27.6 89.6 22 83.5 22 76V66c0-8.8 7.2-16 16-16z" fill="#4338CA" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/></svg>`;
