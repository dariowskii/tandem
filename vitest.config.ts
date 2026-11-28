import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  // Le traduzioni si registrano per contesto (i18n/all.ts, i18n/content.ts): nei test tutte.
  test: { environment: 'happy-dom', setupFiles: ['./tests/setup.ts'] },
});
