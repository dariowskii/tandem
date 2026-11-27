import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import extensionKey from './native-host/extension-key.json' with { type: 'json' };

const PROVIDER_HOSTS = [
  'https://api.anthropic.com/*',
  'https://api.openai.com/*',
  'https://generativelanguage.googleapis.com/*',
  'https://openrouter.ai/*',
];

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // MV3 anche su Firefox (WXT di default userebbe MV2).
  manifestVersion: 3,
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => ({
    name: 'Interactor',
    description:
      "Suggerisce con l'AI quali post LinkedIn commentare, ricondividere o a cui reagire.",
    // nativeMessaging è obbligatorio: se concesso a runtime, Chrome non espone
    // runtime.connectNative al service worker già avviato finché non viene riavviato.
    permissions: ['storage', 'alarms', 'nativeMessaging'],
    host_permissions: ['https://www.linkedin.com/*', ...PROVIDER_HOSTS],
    // Endpoint custom (Ollama, LM Studio, proxy): richiesti a runtime.
    optional_host_permissions: ['http://localhost/*', 'http://127.0.0.1/*', 'https://*/*'],
    action: { default_title: 'Apri Interactor' },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'interactor@local',
              strict_min_version: '128.0',
              data_collection_permissions: { required: ['websiteContent'] },
            },
          },
        }
      : {
          // Chiave pubblica: ID estensione fisso, necessario al manifest del native host.
          key: extensionKey.key,
        }),
  }),
});
