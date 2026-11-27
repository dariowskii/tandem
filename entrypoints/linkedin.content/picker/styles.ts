/** CSS dell'overlay, iniettato nello shadow root: niente stili nella pagina LinkedIn. */
export const PICKER_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.layer {
  position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;
  font: 13px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --accent: #0ea5e9; --accent-rgb: 14,165,233;
  --text: #22c55e; --text-rgb: 34,197,94;
  --author: #a855f7; --author-rgb: 168,85,247;
}
.catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim {
  position: fixed; inset: 0; background: rgba(15,23,42,.38);
  opacity: 0; transition: opacity .35s ease;
}
.layer.ready .catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim { opacity: 1; }
.layer.has-target .catcher { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; background: transparent; }
.scrim { opacity: 0; }
.spot {
  position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 14px;
  box-shadow: 0 0 0 200vmax rgba(15,23,42,.38);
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
  min-width: 380px; max-width: min(560px, calc(100vw - 32px)); padding: 14px 16px; border-radius: 16px;
  background: rgba(255,255,255,.96); color: #0f172a; border: 1px solid rgba(15,23,42,.08);
  box-shadow: 0 20px 60px rgba(15,23,42,.25);
  transition: translate .45s cubic-bezier(.34,1.56,.64,1), opacity .3s ease;
  backdrop-filter: blur(8px);
}
.layer.ready .dock { translate: -50% 0; opacity: 1; }
.steps { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.step { display: flex; align-items: center; gap: 6px; color: #94a3b8; transition: color .25s ease; }
.step i { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 11px; background: rgba(148,163,184,.25); transition: background .25s ease, color .25s ease, scale .3s cubic-bezier(.34,1.56,.64,1); }
.step.active { color: inherit; font-weight: 500; }
.step.active i { background: var(--accent); color: #fff; scale: 1.12; }
.step.done i { background: var(--text); color: #fff; }
.sep { flex: 1; height: 1px; background: rgba(148,163,184,.35); min-width: 12px; }
.msg { font-size: 14px; font-weight: 500; }
.muted { color: #64748b; font-size: 12px; }
.row { display: flex; align-items: center; gap: 8px; }
.row .grow { flex: 1; }
.dock button {
  font: inherit; font-size: 12px; padding: 6px 12px; border-radius: 8px; cursor: pointer;
  border: 1px solid rgba(15,23,42,.15); background: transparent; color: #0f172a;
  transition: background .15s ease, scale .1s ease;
}
.dock button:hover { background: rgba(148,163,184,.15); }
.dock button:active { scale: .97; }
.dock button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.dock button.primary:hover { background: #0284c7; }
.dock button:disabled { opacity: .5; cursor: default; }
.ok { color: #16a34a; } .warn { color: #d97706; } .err { color: #dc2626; }
.sample { font-size: 12px; display: flex; flex-wrap: wrap; gap: 4px; }
.sample span { padding: 2px 8px; border-radius: 999px; background: rgba(148,163,184,.18); }
@media (prefers-color-scheme: dark) {
  .dock { background: rgba(23,23,23,.94); color: #f5f5f5; border-color: rgba(255,255,255,.1); }
  .dock button:not(.primary) { color: #f5f5f5; border-color: rgba(255,255,255,.2); }
  .dock .muted { color: #a3a3a3; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;
