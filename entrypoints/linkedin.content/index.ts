import type { ContentMessage } from '@/lib/messaging';
import { initI18n } from '@/lib/i18n/setup';
import { autoscrollStateItem, selectorHealthItem, selectorOverridesItem } from '@/lib/settings';
import { SelectorPicker } from './picker/overlay';
import { resolveSelectors } from './selectors';
import { AutoScroller } from './autoscroll';
import { BadgeManager } from './badges/manager';
import { FeedObserver } from './observer';

export default defineContentScript({
  // LinkedIn è una SPA: il feed può essere raggiunto senza ricaricare la pagina.
  matches: ['https://www.linkedin.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    void initI18n();
    let observer: FeedObserver | null = null;
    let scroller: AutoScroller | null = null;
    let picker: SelectorPicker | null = null;
    let badges: BadgeManager | null = null;
    let overrides: Awaited<ReturnType<typeof selectorOverridesItem.getValue>> = null;

    // Selettori personalizzati salvati col picker: applicati subito e a ogni modifica.
    void selectorOverridesItem.getValue().then((o) => {
      overrides = o;
      observer?.setSelectors(resolveSelectors(o));
    });
    const unwatch = selectorOverridesItem.watch((o) => {
      overrides = o;
      observer?.setSelectors(resolveSelectors(o));
    });

    const openPicker = () => {
      if (picker || !observer) return false;
      void scroller?.stop();
      observer.paused = true;
      picker = new SelectorPicker((saved) => {
        picker = null;
        if (observer) observer.paused = false;
        if (saved) void selectorHealthItem.setValue({ state: 'unknown', candidates: 0, extracted: 0, checkedAt: Date.now() });
      });
      picker.open();
      return true;
    };

    const sync = () => {
      const onFeed = location.pathname.startsWith('/feed');
      if (onFeed && !observer) {
        observer = new FeedObserver();
        badges = new BadgeManager();
        void badges.start();
        observer.onPost = (card, post) => badges?.attach(card, post);
        observer.onCard = (card) => badges?.reattach(card);
        observer.setSelectors(resolveSelectors(overrides));
        scroller = new AutoScroller(observer);
        observer.start();
      } else if (!onFeed && observer) {
        picker?.close();
        badges?.stop();
        badges = null;
        void scroller?.stop();
        observer.stop();
        observer = null;
        scroller = null;
      }
    };

    sync();
    ctx.addEventListener(window, 'wxt:locationchange', sync);
    ctx.onInvalidated(() => {
      unwatch();
      picker?.close();
      badges?.stop();
      void scroller?.stop();
      observer?.stop();
    });

    // Lo stato dell'auto-scroll non sopravvive a un reload della pagina.
    void autoscrollStateItem.setValue('off');

    browser.runtime.onMessage.addListener((raw, sender, sendResponse) => {
      if (sender.id !== browser.runtime.id) return;
      const msg = raw as ContentMessage;
      if (msg.type === 'ping') {
        sendResponse({ onFeed: !!observer });
      } else if (msg.type === 'autoscroll:start') {
        void scroller?.start(msg.limits);
        sendResponse({ ok: !!scroller });
      } else if (msg.type === 'picker:start') {
        sendResponse({ ok: openPicker() });
      } else if (msg.type === 'autoscroll:stop') {
        void scroller?.stop();
        sendResponse({ ok: true });
      }
    });
  },
});
