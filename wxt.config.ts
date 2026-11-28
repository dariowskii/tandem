import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import extensionKey from './native-host/extension-key.json' with { type: 'json' };

/** Runtime ONNX per transformers.js (embedding locali): solo la variante WASM a thread singolo. */
const ORT_FILES = ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs'];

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
    resolve: {
      // transformers.js importa la build WebGPU di ONNX, che si porta dietro un WASM da 26 MB.
      // Usiamo la build solo WASM, che carica i file da ort/ (vedi ORT_FILES).
      alias: { 'onnxruntime-web/webgpu': resolve('node_modules/onnxruntime-web/dist/ort.wasm.min.mjs') },
    },
  }),
  hooks: {
    // I file WASM vanno nel pacchetto: MV3 non permette codice scaricato a runtime.
    'build:publicAssets': (_wxt, files) => {
      for (const name of ORT_FILES) files.push({ absoluteSrc: resolve('node_modules/onnxruntime-web/dist', name), relativeDest: `ort/${name}` });
    },
  },
  manifest: ({ browser }) => ({
    name: 'Tandem',
    // Testi del manifest tradotti in public/_locales (nome del prodotto invariato).
    default_locale: 'en',
    description: '__MSG_extDescription__',
    // nativeMessaging è obbligatorio: se concesso a runtime, Chrome non espone
    // runtime.connectNative al service worker già avviato finché non viene riavviato.
    // offscreen (solo Chromium): pagina nascosta per gli embedding locali, il service worker non basta.
    // declarativeNetRequestWithHostAccess: solo per togliere l'header Origin dalle richieste di Tandem verso localhost (Ollama), senza avvisi all'installazione.
    permissions: ['storage', 'alarms', 'nativeMessaging', 'declarativeNetRequestWithHostAccess', ...(browser === 'firefox' ? [] : ['offscreen'])],
    host_permissions: ['https://www.linkedin.com/*', ...PROVIDER_HOSTS],
    // Endpoint custom (Ollama, LM Studio, proxy), modelli di embedding e immagini dei post (media.licdn.com): richiesti a runtime.
    optional_host_permissions: ['http://localhost/*', 'http://127.0.0.1/*', 'https://*/*', 'https://huggingface.co/*', 'https://*.hf.co/*', 'https://media.licdn.com/*'],
    // transformers.js compila WebAssembly: serve 'wasm-unsafe-eval' (niente eval di JavaScript).
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" },
    action: { default_title: '__MSG_actionTitle__' },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'tandem@local',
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
