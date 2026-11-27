import './preview.css';
import { browserStub } from './browser-stub';

// Il side panel usa `browser` come globale (auto-import di WXT).
(globalThis as unknown as { browser: unknown }).browser = browserStub;

const scenario = new URLSearchParams(location.search).get('scenario') ?? 'main';
const [{ seed }, { createRoot }, { default: App }] = await Promise.all([import('./seed'), import('react-dom/client'), import('@/entrypoints/sidepanel/App')]);
await seed(scenario);
createRoot(document.getElementById('root')!).render(<App />);
