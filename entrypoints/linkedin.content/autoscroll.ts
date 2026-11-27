import { autoscrollStateItem, type Settings } from '@/lib/settings';
import type { FeedObserver } from './observer';
import { SEL } from './selectors';

function scroller(): Element {
  return document.querySelector(SEL.scrollContainer) ?? document.scrollingElement ?? document.documentElement;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Scroll automatico opt-in, a ritmo umano. Si ferma da solo ai limiti, quando
 * la tab va in background, quando l'utente interagisce o quando il feed non
 * carica più. Non clicca mai nulla.
 */
export class AutoScroller {
  private running = false;
  private timer: number | undefined;
  private stopListeners: (() => void) | null = null;

  constructor(private observer: FeedObserver) {}

  get isRunning(): boolean {
    return this.running;
  }

  /** I limiti arrivano dal side panel: il content script non legge le impostazioni. */
  async start(autoscroll: Settings['autoscroll']): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.setStatus('running');

    const startCount = this.observer.count;
    const deadline = Date.now() + autoscroll.maxMinutes * 60_000;
    let lastHeight = 0;
    let stuck = 0;

    const userStop = (e: Event) => {
      if (e.isTrusted) void this.stop();
    };
    const visibility = () => {
      if (document.hidden) void this.stop();
    };
    const events = ['wheel', 'mousedown', 'keydown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, userStop, { passive: true }));
    document.addEventListener('visibilitychange', visibility);
    this.stopListeners = () => {
      events.forEach((ev) => window.removeEventListener(ev, userStop));
      document.removeEventListener('visibilitychange', visibility);
    };

    const step = () => {
      if (!this.running) return;
      if (this.observer.count - startCount >= autoscroll.maxPosts || Date.now() > deadline) {
        void this.stop();
        return;
      }
      const el = scroller();
      const height = el.scrollHeight;
      const atBottom = el.scrollTop + el.clientHeight >= height - 50;
      if (atBottom && height === lastHeight) {
        if (++stuck >= 3) {
          void this.stop();
          return;
        }
      } else {
        stuck = 0;
      }
      lastHeight = height;
      el.scrollBy({ top: el.clientHeight * rand(0.45, 0.85), behavior: 'smooth' });
      this.timer = window.setTimeout(step, rand(autoscroll.minDelaySec, autoscroll.maxDelaySec) * 1000);
    };
    this.timer = window.setTimeout(step, 600);
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    clearTimeout(this.timer);
    this.stopListeners?.();
    this.stopListeners = null;
    await this.setStatus('off');
  }

  private async setStatus(state: 'off' | 'running'): Promise<void> {
    await autoscrollStateItem.setValue(state);
  }
}
