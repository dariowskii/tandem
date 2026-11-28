import '@/lib/i18n/content';
import type { ContentMessage } from '@/lib/messaging';
import { initI18n } from '@/lib/i18n/setup';
import { autoscrollStateItem, selectorHealthItem, selectorOverridesItem } from '@/lib/settings';
import { SelectorPicker } from './picker/overlay';
import { resolveSelectors } from './selectors';
import { AutoScroller } from './autoscroll';
import { BadgeManager } from './badges/manager';
import { FeedObserver } from './observer';
import { PastCommentScanner } from './past';
import { ComposerIdeas } from './composer-ideas';
import { HealthBubble } from './health-bubble';
import { ProfileInsightsSection } from './profile-insights';
import { RightRail } from './right-rail';
import { CommentAdvisor } from './comment-advisor';

/** Pagina con i tuoi commenti (Attività → Commenti). */
const ACTIVITY_RE = /^\/in\/[^/]+\/recent-activity\/comments/;
/** Pagina di un profilo: la sezione compare solo se è il tuo (controllato sul DOM). */
const PROFILE_RE = /^\/in\/[^/]+\/?$/;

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
    let feedPast: PastCommentScanner | null = null;
    let advisor: CommentAdvisor | null = null;
    let bubble: HealthBubble | null = null;
    let unwatchHealth: (() => void) | null = null;
    let activity: { scanner: PastCommentScanner; mo: MutationObserver; timer?: number } | null = null;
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
      bubble?.hide();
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

    const sync = (path = location.pathname) => {
      const onFeed = path.startsWith('/feed');
      if (onFeed && !observer) {
        observer = new FeedObserver();
        badges = new BadgeManager();
        void badges.start();
        feedPast = new PastCommentScanner('feed');
        const past = feedPast;
        void past.init();
        advisor = new CommentAdvisor();
        void advisor.start();
        observer.onPost = (card, post) => {
          badges?.attach(card, post);
          // Commenti in anteprima sotto il post: consiglio su cosa farne.
          advisor?.attach(card, post);
          // Un tuo commento già pubblicato sotto questo post: candidato per la memoria.
          past.scan([card]);
        };
        observer.onCard = (card) => {
          badges?.reattach(card);
          advisor?.scan(card);
        };
        observer.setSelectors(resolveSelectors(overrides));
        scroller = new AutoScroller(observer);
        observer.start();
        // Post non più riconosciuti: bubble che invita a selezionare una card (e «!» sull'icona, dal background).
        bubble = new HealthBubble(openPicker);
        const b = bubble;
        void selectorHealthItem.getValue().then((h) => b.update(h));
        unwatchHealth = selectorHealthItem.watch((h) => b.update(h));
      } else if (!onFeed && observer) {
        unwatchHealth?.();
        unwatchHealth = null;
        bubble?.hide();
        bubble = null;
        feedPast?.stop();
        feedPast = null;
        advisor?.stop();
        advisor = null;
        picker?.close();
        badges?.stop();
        badges = null;
        void scroller?.stop();
        observer.stop();
        observer = null;
        scroller = null;
      }
    };

    // Pagina attività: i tuoi commenti con il post a cui rispondono, man mano che scorri.
    const syncActivity = (path = location.pathname) => {
      const on = ACTIVITY_RE.test(path);
      if (on && !activity) {
        const scanner = new PastCommentScanner('activity');
        const scanAll = () => scanner.scan(document.querySelectorAll('[role="listitem"][componentkey^="update-card-"]'));
        const mo = new MutationObserver(() => {
          if (activity?.timer) return;
          activity!.timer = window.setTimeout(() => {
            if (activity) activity.timer = undefined;
            scanAll();
          }, 800);
        });
        activity = { scanner, mo };
        void scanner.init().then(scanAll);
        mo.observe(document.body, { childList: true, subtree: true });
      } else if (!on && activity) {
        activity.mo.disconnect();
        clearTimeout(activity.timer);
        activity.scanner.stop();
        activity = null;
      }
    };

    // Statistiche e consiglio nella pagina del proprio profilo.
    let insights: { section: ProfileInsightsSection; path: string } | null = null;
    const syncProfile = (path = location.pathname) => {
      const on = PROFILE_RE.test(path);
      if (insights && (!on || insights.path !== path)) {
        insights.section.stop();
        insights = null;
      }
      if (on && !insights) {
        const section = new ProfileInsightsSection();
        section.start();
        insights = { section, path };
      }
    };

    // Colonna destra di LinkedIn nascosta (con il pannello aperto o sempre), se l'utente lo chiede.
    const rail = new RightRail();
    rail.start();

    // Idee per un post nel box «Crea post», su qualunque pagina di LinkedIn.
    const ideas = new ComposerIdeas();
    ideas.start();

    sync();
    syncActivity();
    syncProfile();
    // Con la Navigation API l'evento arriva prima che l'URL cambi: si usa la
    // destinazione, poi si ricontrolla l'URL reale (navigazione annullata o reindirizzata).
    let recheck: number | undefined;
    ctx.addEventListener(window, 'wxt:locationchange', (e) => {
      const path = e.newUrl.pathname;
      sync(path);
      syncActivity(path);
      syncProfile(path);
      clearTimeout(recheck);
      recheck = window.setTimeout(() => {
        sync();
        syncActivity();
        syncProfile();
      }, 1500);
    });
    ctx.onInvalidated(() => {
      clearTimeout(recheck);
      insights?.section.stop();
      rail.stop();
      unwatch();
      unwatchHealth?.();
      bubble?.hide();
      ideas.stop();
      activity?.mo.disconnect();
      activity?.scanner.stop();
      picker?.close();
      badges?.stop();
      advisor?.stop();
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
