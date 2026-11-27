// Anteprima del side panel fuori dall'estensione: npm run preview:panel
// Scenari: ?scenario=main | setup | analyzing | error | broken
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: 'wxt/utils/storage', replacement: here('./storage-stub.ts') },
      { find: /^@\//, replacement: `${here('../..')}/` },
    ],
  },
  server: { port: 5181, strictPort: false },
});
