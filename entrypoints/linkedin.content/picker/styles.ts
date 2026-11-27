/** CSS dell'overlay, iniettato nello shadow root: niente stili nella pagina LinkedIn. */
export const PICKER_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.layer {
  position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;
  font: 14px/1.43 -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Fira Sans", Ubuntu, Oxygen, "Oxygen Sans", Cantarell, "Droid Sans", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Lucida Grande", Helvetica, Arial, sans-serif;
  /* Colori LinkedIn: blu per la card, verde per il testo, viola "Supporto" per l'autore */
  --accent: #0a66c2; --accent-rgb: 10,102,194;
  --text: #01754f; --text-rgb: 1,117,79;
  --author: #715e86; --author-rgb: 113,94,134;
}
.catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim {
  position: fixed; inset: 0; background: rgba(0,0,0,.45);
  opacity: 0; transition: opacity .35s ease;
}
.layer.ready .catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim { opacity: 1; }
.layer.has-target .catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim { opacity: 0; }
.spot {
  position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 10px;
  box-shadow: 0 0 0 200vmax rgba(0,0,0,.45);
  opacity: 0; transition: opacity .25s ease, border-radius .3s ease;
  will-change: transform, width, height;
}
.layer.has-target .spot { opacity: 1; }
.ring {
  position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 14px;
  border: 2px solid var(--accent);
  box-shadow: 0 0 0 4px rgba(var(--accent-rgb), .18), 0 10px 40px rgba(var(--accent-rgb), .25);
  opacity: 0; transition: opacity .2s ease, border-color .25s ease, box-shadow .25s ease;
  will-change: transform, width, height;
}
.layer.has-target .ring { opacity: 1; }
.ring.locked { border-color: var(--accent); box-shadow: 0 0 0 6px rgba(var(--accent-rgb), .28), 0 12px 48px rgba(var(--accent-rgb), .35); }
.ring.pulse { animation: pulse .45s cubic-bezier(.34,1.56,.64,1); }
@keyframes pulse { 0% { scale: .985; } 60% { scale: 1.012; } 100% { scale: 1; } }
.chip {
  position: fixed; left: 0; top: 0; padding: 4px 10px; border-radius: 999px;
  background: var(--accent); color: #fff; font-weight: 500; font-size: 12px; white-space: nowrap;
  opacity: 0; transform-origin: left bottom; transition: opacity .2s ease, background .25s ease;
  will-change: transform;
}
.layer.has-target .chip { opacity: 1; }
.mark {
  position: fixed; border-radius: 8px; border: 2px dashed; opacity: 0;
  transition: opacity .25s ease, left .35s cubic-bezier(.34,1.56,.64,1), top .35s cubic-bezier(.34,1.56,.64,1), width .35s cubic-bezier(.34,1.56,.64,1), height .35s cubic-bezier(.34,1.56,.64,1);
}
.mark.on { opacity: 1; }
.mark.text { border-color: var(--text); background: rgba(var(--text-rgb), .08); }
.mark.author { border-color: var(--author); background: rgba(var(--author-rgb), .08); }
.mark span {
  position: absolute; top: -22px; left: -2px; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 500; color: #fff;
}
.mark.text span { background: var(--text); }
.mark.author span { background: var(--author); }
.halo {
  position: fixed; left: 0; top: 0; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%;
  border: 1.5px solid rgba(var(--accent-rgb), .7); background: transparent;
  transition: opacity .2s ease, border-color .2s ease; will-change: transform;
}
.halo.snapped { border-color: rgba(var(--accent-rgb), .35); }
.dock {
  position: fixed; left: 50%; bottom: 24px; translate: -50% 24px; opacity: 0;
  pointer-events: auto; display: flex; flex-direction: column; gap: 10px;
  min-width: 400px; max-width: min(560px, calc(100vw - 32px)); padding: 16px; border-radius: 8px;
  background: #fff; color: rgba(0,0,0,.9);
  box-shadow: 0 0 0 1px rgba(140,140,140,.2), 0 12px 32px rgba(0,0,0,.25);
  transition: translate .45s cubic-bezier(.34,1.56,.64,1), opacity .3s ease;
}
.layer.ready .dock { translate: -50% 0; opacity: 1; }
.steps { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.step { display: flex; align-items: center; gap: 6px; color: #94a3b8; transition: color .25s ease; }
.step i { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 11px; background: rgba(148,163,184,.25); transition: background .25s ease, color .25s ease, scale .3s cubic-bezier(.34,1.56,.64,1); }
.step.active { color: inherit; font-weight: 500; }
.step.active i { background: var(--accent); color: #fff; scale: 1.12; }
.step.done i { background: var(--text); color: #fff; }
.sep { flex: 1; height: 1px; background: rgba(148,163,184,.35); min-width: 12px; }
.msg { font-size: 16px; font-weight: 600; }
.muted { color: rgba(0,0,0,.6); font-size: 13px; }
.row { display: flex; align-items: center; gap: 8px; }
.row .grow { flex: 1; }
.dock button {
  font: inherit; font-size: 14px; font-weight: 600; line-height: 20px; padding: 5px 16px; border-radius: 999px; cursor: pointer;
  border: 0; background: transparent; color: rgba(0,0,0,.6);
  transition: background .15s ease, box-shadow .15s ease, color .15s ease, scale .1s ease;
}
.dock button:hover { background: rgba(0,0,0,.08); color: rgba(0,0,0,.9); }
.dock button:active { scale: .97; }
.dock button.secondary { color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.dock button.secondary:hover { background: rgba(112,181,249,.1); color: #004182; box-shadow: inset 0 0 0 2px #004182; }
.dock button.primary { background: var(--accent); color: #fff; }
.dock button.primary:hover { background: #004182; color: #fff; }
.dock button:disabled { opacity: .5; cursor: default; }
.ok { color: #01754f; } .warn { color: #915907; } .err { color: #cc1016; }
.sample { font-size: 12px; display: flex; flex-wrap: wrap; gap: 4px; }
.sample span { padding: 3px 10px; border-radius: 999px; background: #eef3f8; color: #004182; font-weight: 600; }
@media (prefers-color-scheme: dark) {
  .layer { --accent: #71b7fb; --accent-rgb: 113,183,251; }
  .dock { background: #1b1f23; color: rgba(255,255,255,.9); box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 12px 32px rgba(0,0,0,.6); }
  .dock .muted { color: rgba(255,255,255,.6); }
  .dock button:not(.primary):not(.secondary) { color: rgba(255,255,255,.6); }
  .dock button:not(.primary):not(.secondary):hover { background: rgba(255,255,255,.08); color: #fff; }
  .dock button.primary { color: #000; }
  .dock button.primary:hover { background: #a8d4ff; color: #000; }
  .sample span { background: rgba(113,183,251,.12); color: #a8d4ff; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;
