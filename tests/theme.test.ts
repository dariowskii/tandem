import { describe, expect, it } from 'vitest';
import { themed } from '@/entrypoints/linkedin.content/theme';

describe('tema di LinkedIn', () => {
  it('riscrive i blocchi dark sotto .li-dark (antenato o elemento stesso)', () => {
    const css = `.a { color: red; }\n@media (prefers-color-scheme: dark) {\n  .a, .b .c { color: blue; }\n  .d:hover { color: green; }\n}\n.e { x: 1; }`;
    const out = themed(css);
    expect(out).not.toContain('prefers-color-scheme');
    expect(out).toContain('.li-dark .a, .li-dark:is(.a), .li-dark .b .c, .li-dark:is(.b .c) { color: blue; }');
    expect(out).toContain('.li-dark .d:hover, .li-dark:is(.d:hover) { color: green; }');
    expect(out).toContain('.a { color: red; }');
    expect(out).toContain('.e { x: 1; }');
  });
});
