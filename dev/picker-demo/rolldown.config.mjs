// Demo del selettore visuale su un feed "ridisegnato" finto: npm run demo:picker
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export default {
  input: here('./entry.ts'),
  output: { file: here('./picker.js'), format: 'iife' },
  plugins: [
    {
      // Le impostazioni vere usano le API dell'estensione: nella demo si usa uno stub.
      name: 'settings-stub',
      resolveId: (id) => (id === '@/lib/settings' ? here('./settings-stub.ts') : null),
    },
  ],
  resolve: { alias: { '@': here('../..') } },
};
