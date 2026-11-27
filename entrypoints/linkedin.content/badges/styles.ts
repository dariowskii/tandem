/** Stili dei badge in pagina: tutti dentro lo shadow root, nessun CSS nella pagina LinkedIn. */
export const BADGE_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap {
  position: absolute; top: 6px; right: 96px; z-index: 3;
  font: 500 12px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --c: #4f46e5; --c-rgb: 79,70,229; --fg: #fff;
}
.pill {
  position: relative; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 4px;
  border: 0; border-radius: 999px; cursor: pointer; color: var(--fg); background: var(--c);
  box-shadow: 0 4px 14px rgba(var(--c-rgb), .35), inset 0 0 0 1px rgba(255,255,255,.18);
  animation: enter .55s cubic-bezier(.34,1.56,.64,1) both;
  transition: background .35s ease, box-shadow .35s ease, transform .2s ease, opacity .3s ease, padding .4s cubic-bezier(.34,1.3,.64,1), gap .4s ease;
  white-space: nowrap; font: inherit;
}
.pill:hover { transform: translateY(-1px) scale(1.03); box-shadow: 0 8px 22px rgba(var(--c-rgb), .45), inset 0 0 0 1px rgba(255,255,255,.25); }
.pill:active { transform: scale(.97); }
.mark { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.95); flex: none; }
.mark svg { width: 12px; height: 12px; }
.dot { width: 7px; height: 7px; border-radius: 50%; flex: none; box-shadow: 0 0 0 2px rgba(255,255,255,.85); }
.score { padding: 2px 6px; margin-left: 2px; border-radius: 999px; background: rgba(255,255,255,.22); font-variant-numeric: tabular-nums; font-size: 11px; }
.label { display: inline-block; animation: swap .35s ease both; }

/* Stati */
.s-collected { --c: #4f46e5; --c-rgb: 79,70,229; }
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
  --c: #1e1b4b; --c-rgb: 99,102,241;
  background: transparent; overflow: hidden; isolation: isolate;
  animation: enter .55s cubic-bezier(.34,1.56,.64,1) both, glow 2.4s ease-in-out infinite;
}
.s-pending::before {
  content: ''; position: absolute; left: 50%; top: 50%; width: 240px; height: 240px; margin: -120px 0 0 -120px; z-index: -2;
  background:
    conic-gradient(from 0deg, transparent 0 42%, rgba(99,102,241,.85) 60%, #22d3ee 78%, #f0abfc 87%, #fff 90%, transparent 91%),
    conic-gradient(from 180deg, rgba(99,102,241,.35), rgba(34,211,238,.35), rgba(245,158,11,.3), rgba(99,102,241,.35));
  animation: rot 1.5s linear infinite;
}
.s-pending::after {
  content: ''; position: absolute; inset: 2px; border-radius: inherit; z-index: -1;
  background: linear-gradient(135deg, #1e1b4b, #312e81);
}
.s-pending .label {
  background: linear-gradient(90deg, #a5b4fc 0%, #ffffff 45%, #67e8f9 55%, #a5b4fc 100%);
  background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: swap .35s ease both, shimmer 1.6s linear infinite;
}
.s-pending .mark { animation: breathe 1.5s ease-in-out infinite; }
.s-comment { --c: #0284c7; --c-rgb: 2,132,199; }
.s-repost { --c: #059669; --c-rgb: 5,150,105; }
.s-react { --c: #d97706; --c-rgb: 217,119,6; }
.s-skip, .s-filtered { --c: #737373; --c-rgb: 115,115,115; opacity: .55; }
.s-skip:hover, .s-filtered:hover { opacity: 1; }
.s-paused { --c: #b45309; --c-rgb: 180,83,9; }
.s-error { --c: #dc2626; --c-rgb: 220,38,38; }
.s-done { --c: #16a34a; --c-rgb: 22,163,74; opacity: .7; }
.s-dismissed { --c: #737373; --c-rgb: 115,115,115; opacity: .45; }
.bump { animation: bump .5s cubic-bezier(.34,1.56,.64,1); }

/* Scintille per i post molto rilevanti */
.burst { position: absolute; left: 13px; top: 13px; pointer-events: none; }
.burst i { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--k); animation: fly .9s cubic-bezier(.2,.7,.3,1) forwards; }

/* Badge compagni (dopo l'analisi), a sinistra della chip */
.wrap { display: flex; align-items: center; gap: 6px; }
.companions { display: flex; gap: 4px; align-items: center; }
.mini {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 999px;
  font: 600 11px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; white-space: nowrap;
  color: var(--mc); background: var(--mb); box-shadow: inset 0 0 0 1px var(--mr);
  animation: slidein .5s cubic-bezier(.34,1.56,.64,1) both; animation-delay: calc(var(--i, 0) * 90ms);
}
.mini.lead { --mc: #6d28d9; --mb: #f5f3ff; --mr: #ddd6fe; }
.mini.colleague { --mc: #047857; --mb: #ecfdf5; --mr: #a7f3d0; }
.mini.competitor { --mc: #be123c; --mb: #fff1f2; --mr: #fecdd3; }
.mini.watch { --mc: #0369a1; --mb: #f0f9ff; --mr: #bae6fd; }
.mini.signal { --mc: #92400e; --mb: #fffbeb; --mr: #fde68a; }
.mini.repost { --mc: #374151; --mb: #f9fafb; --mr: #e5e7eb; }

/* Guida con freccia verso il pulsante di LinkedIn */
.layer { position: absolute; left: 0; top: 0; width: 100%; height: 0; pointer-events: none; }
.target-ring {
  position: absolute; border-radius: 999px; pointer-events: none;
  box-shadow: 0 0 0 2px #6366f1, 0 0 0 6px rgba(99,102,241,.25);
  animation: target 1.6s ease-in-out infinite, fadein .3s ease both;
}
.coach {
  position: absolute; width: 270px; padding: 12px 12px 10px; border-radius: 14px; pointer-events: auto;
  background: linear-gradient(160deg, #1e1b4b, #312e81 60%, #3730a3); color: #eef2ff;
  box-shadow: 0 16px 40px rgba(30,27,75,.45), inset 0 0 0 1px rgba(255,255,255,.08);
  font: 400 12.5px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  transform-origin: var(--ox, 24px) 100%; animation: coachin .55s cubic-bezier(.34,1.56,.64,1) both;
}
.coach.out { animation: coachout .25s ease forwards; }
.coach::after {
  content: ''; position: absolute; bottom: -7px; left: var(--ax, 24px); width: 14px; height: 14px; margin-left: -7px;
  background: #3730a3; transform: rotate(45deg); border-radius: 2px;
  animation: nudge 1.2s ease-in-out infinite;
}
.coach .head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.coach .emoji { font-size: 20px; line-height: 1; animation: wiggle 1.8s ease-in-out infinite; }
.coach .title { font-weight: 650; font-size: 13px; flex: 1; }
.coach .x { all: unset; cursor: pointer; opacity: .6; padding: 2px 4px; border-radius: 6px; }
.coach .x:hover { opacity: 1; background: rgba(255,255,255,.12); }
.coach ol { margin: 0 0 8px; padding-left: 18px; color: #c7d2fe; }
.coach li { margin: 2px 0; }
.coach .actions { display: flex; justify-content: flex-end; gap: 6px; }
.coach .cbtn {
  all: unset; cursor: pointer; font-weight: 600; font-size: 12px; padding: 6px 10px; border-radius: 8px;
  background: rgba(255,255,255,.12); color: #fff; transition: background .15s ease, transform .1s ease;
}
.coach .cbtn:hover { background: rgba(255,255,255,.2); }
.coach .cbtn:active { transform: scale(.96); }
.coach .cbtn.primary { background: #f59e0b; color: #1e1b4b; }
.coach .cbtn.primary:hover { background: #fbbf24; }

/* Pulsante "Salva come esempio" sul box commento di LinkedIn */
.save {
  position: absolute; pointer-events: auto; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px 0 6px;
  border: 0; border-radius: 999px; cursor: pointer; white-space: nowrap;
  font: 600 11.5px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  background: #f59e0b; color: #451a03; box-shadow: 0 6px 18px rgba(245,158,11,.4), inset 0 0 0 1px rgba(255,255,255,.35);
  animation: savein .5s cubic-bezier(.34,1.56,.64,1) both;
  transition: background .3s ease, color .3s ease, box-shadow .3s ease, transform .15s ease, opacity .25s ease;
}
.save:hover { transform: translateY(-1px) scale(1.04); box-shadow: 0 10px 24px rgba(245,158,11,.5); }
.save:active { transform: scale(.96); }
.save .ico { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: rgba(255,255,255,.55); font-size: 10px; }
.save.saved { background: #059669; color: #fff; box-shadow: 0 6px 18px rgba(5,150,105,.4); }
.save.saved .ico { background: rgba(255,255,255,.25); animation: bump .5s cubic-bezier(.34,1.56,.64,1); }
.save.out { animation: saveout .25s ease forwards; }
.toast {
  position: absolute; pointer-events: none; padding: 6px 10px; border-radius: 10px; white-space: nowrap;
  font: 600 11.5px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  background: #1e1b4b; color: #e0e7ff; box-shadow: 0 8px 22px rgba(30,27,75,.35);
  animation: savein .45s cubic-bezier(.34,1.56,.64,1) both, saveout .3s ease 2.2s forwards;
}

/* Popover */
.pop {
  position: absolute; top: 34px; right: 0; width: 300px; padding: 12px; border-radius: 14px;
  background: #fff; color: #0f172a; box-shadow: 0 18px 50px rgba(15,23,42,.22), 0 0 0 1px rgba(15,23,42,.06);
  font: 400 12.5px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  transform-origin: top right; animation: pop .35s cubic-bezier(.34,1.56,.64,1) both; cursor: default; white-space: normal;
}
.pop[hidden] { display: none; }
.pop h4 { margin: 0 0 6px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.pop p { margin: 0 0 8px; color: #475569; }
.tag { padding: 1px 6px; border-radius: 5px; font-size: 10.5px; font-weight: 600; }
.lead { background: #f5f3ff; color: #6d28d9; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; }
.draft { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; margin-bottom: 8px; color: #0f172a; user-select: text; }
.row { display: flex; gap: 6px; justify-content: flex-end; }
.btn { font: 500 12px/1 inherit; font-family: inherit; padding: 7px 10px; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; color: #0f172a; cursor: pointer; }
.btn:hover { background: #f1f5f9; }
.btn.primary { background: #4f46e5; border-color: #4f46e5; color: #fff; }
.btn.primary:hover { background: #4338ca; }
@media (prefers-color-scheme: dark) {
  .pop { background: #171717; color: #f5f5f5; box-shadow: 0 18px 50px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.08); }
  .pop p { color: #a3a3a3; }
  .draft { background: #0a0a0a; border-color: #262626; color: #f5f5f5; }
  .lead { background: #2e1065; color: #ddd6fe; }
  .btn { background: #171717; border-color: #333; color: #f5f5f5; }
  .btn:hover { background: #262626; }
}

@keyframes enter { from { opacity: 0; transform: translateY(-8px) scale(.6); } to { opacity: 1; transform: none; } }
@keyframes swap { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes ring { 0% { box-shadow: 0 0 0 0 rgba(var(--c-rgb), .5); } 70%, 100% { box-shadow: 0 0 0 10px rgba(var(--c-rgb), 0); } }
@keyframes rot { to { transform: rotate(360deg); } }
@keyframes glow {
  0%, 100% { box-shadow: 0 0 10px rgba(99,102,241,.45), 0 0 0 0 rgba(34,211,238,0); }
  50% { box-shadow: 0 0 18px rgba(34,211,238,.55), 0 0 0 3px rgba(34,211,238,.12); }
}
@keyframes shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
@keyframes breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(.86) rotate(-8deg); } }
@keyframes bump { 0% { transform: scale(1); } 40% { transform: scale(1.12); } 100% { transform: scale(1); } }
@keyframes fly { from { opacity: 1; transform: translate(0,0) scale(1); } to { opacity: 0; transform: translate(var(--x), var(--y)) scale(.3); } }
@keyframes savein { from { opacity: 0; transform: translateY(6px) scale(.7); } to { opacity: 1; transform: none; } }
@keyframes saveout { to { opacity: 0; transform: translateY(-4px) scale(.9); } }
@keyframes slidein { from { opacity: 0; transform: translateX(10px) scale(.7); } to { opacity: 1; transform: none; } }
@keyframes fadein { from { opacity: 0; } to { opacity: 1; } }
@keyframes target { 0%, 100% { box-shadow: 0 0 0 2px #6366f1, 0 0 0 4px rgba(99,102,241,.3); } 50% { box-shadow: 0 0 0 2px #22d3ee, 0 0 0 10px rgba(34,211,238,0); } }
@keyframes coachin { from { opacity: 0; transform: translateY(10px) scale(.85); } to { opacity: 1; transform: none; } }
@keyframes coachout { to { opacity: 0; transform: translateY(6px) scale(.92); } }
@keyframes nudge { 0%, 100% { transform: translateY(0) rotate(45deg); } 50% { transform: translateY(3px) rotate(45deg); } }
@keyframes wiggle { 0%, 100% { transform: rotate(0); } 15% { transform: rotate(-12deg) scale(1.1); } 30% { transform: rotate(10deg); } 45% { transform: rotate(0); } }
@keyframes pop { from { opacity: 0; transform: scale(.85) translateY(-6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;

/** Logo in miniatura per il badge. */
export const MARK_SVG = `<svg viewBox="0 0 128 128" aria-hidden="true"><path d="M30 40c0-7.7 6.3-14 14-14h40c7.7 0 14 6.3 14 14v26c0 7.7-6.3 14-14 14H58l-16 14v-14c-6.6-.5-12-6.4-12-13.3V40z" fill="#4338CA"/><path d="M64 34c1.6 9.4 5.6 13.4 15 15-9.4 1.6-13.4 5.6-15 15-1.6-9.4-5.6-13.4-15-15 9.4-1.6 13.4-5.6 15-15z" fill="#F59E0B"/></svg>`;
