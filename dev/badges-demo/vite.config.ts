// Demo dei badge in pagina: npm run demo:badges
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  resolve: {
    alias: [
      { find: 'wxt/utils/storage', replacement: here('../panel-preview/storage-stub.ts') },
      { find: /^@\//, replacement: `${here('../..')}/` },
    ],
  },
  server: { port: 5182, strictPort: false },
});
