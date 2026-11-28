import '@/lib/i18n/all';
// Galleria statica delle fasi del badge (chiaro e scuro): /phases.html
import { browserStub } from '../panel-preview/browser-stub';

(globalThis as unknown as { browser: unknown }).browser = browserStub;
const [{ BADGE_CSS, MARK_SVG }, { PHASE_GLYPH }, { themed }, { t }] = await Promise.all([
  import('@/entrypoints/linkedin.content/badges/styles'),
  import('@/entrypoints/linkedin.content/badges/manager'),
  import('@/entrypoints/linkedin.content/theme'),
  import('@/lib/i18n'),
]);

for (const [id, dark] of [['light', false], ['dark', true]] as const) {
  const host = document.getElementById(id)!;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = themed(BADGE_CSS) + '.wrap{position:static;display:flex;flex-wrap:wrap;gap:12px;zoom:2}';
  const wrap = document.createElement('div');
  wrap.className = dark ? 'wrap li-dark' : 'wrap';
  for (const phase of ['queued', 'memory', 'semantic', 'images', 'model', 'saving'] as const) {
    const pill = document.createElement('button');
    pill.className = `pill ${phase === 'queued' ? 's-queued' : `s-pending ph-${phase}`}`;
    pill.innerHTML = `<span class="mark">${PHASE_GLYPH[phase] || MARK_SVG}</span><span class="label">${t(`content.pill.phase.${phase}`)}</span>`;
    wrap.append(pill);
  }
  root.append(style, wrap);
}
