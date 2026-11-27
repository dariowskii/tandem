import { useEffect, useState } from 'react';
import type { WxtStorageItem } from 'wxt/utils/storage';

/** Legge un item di storage e si aggiorna quando cambia (anche da altri contesti). */
export function useStorageItem<T>(item: WxtStorageItem<T, Record<string, unknown>>): [T | null, (v: T) => Promise<void>] {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    void item.getValue().then((v) => alive && setValue(v));
    const unwatch = item.watch((v) => setValue(v));
    return () => {
      alive = false;
      unwatch();
    };
  }, [item]);
  return [value, (v: T) => item.setValue(v)];
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

const AVATAR_TINTS = [
  'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200',
  'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200',
];

export function avatarTint(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length]!;
}

/** Tab attiva della finestra: serve a sapere se l'utente è sul feed LinkedIn. */
export function useActiveTab(): { id?: number; url?: string; onLinkedIn: boolean; onFeed: boolean } {
  const [tab, setTab] = useState<{ id?: number; url?: string }>({});
  useEffect(() => {
    const refresh = () =>
      void browser.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab({ id: t?.id, url: t?.url }));
    refresh();
    const onUpdated = (_id: number, info: { url?: string; status?: string }) => {
      if (info.url || info.status === 'complete') refresh();
    };
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(onUpdated);
    browser.windows?.onFocusChanged.addListener(refresh);
    return () => {
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(onUpdated);
      browser.windows?.onFocusChanged.removeListener(refresh);
    };
  }, []);
  const onLinkedIn = !!tab.url?.startsWith('https://www.linkedin.com/');
  return { ...tab, onLinkedIn, onFeed: onLinkedIn && new URL(tab.url!).pathname.startsWith('/feed') };
}

/** Apre le impostazioni su una sezione precisa (#providers, #profiles…). */
export function openOptions(section?: string): void {
  if (!section) {
    void browser.runtime.openOptionsPage();
    return;
  }
  void browser.tabs.create({ url: browser.runtime.getURL(`/options.html#${section}`) });
}

/** nativeMessaging ora è nel manifest: lo chiediamo solo se per qualche motivo manca. */
export async function ensureNativeMessaging(): Promise<boolean> {
  if (await browser.permissions.contains({ permissions: ['nativeMessaging'] })) return true;
  try {
    return await browser.permissions.request({ permissions: ['nativeMessaging'] });
  } catch {
    return false;
  }
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// Pulsanti nello stile di LinkedIn: pillole, blu primario pieno o contornato, testo semibold.
export const btn =
  'inline-flex items-center gap-1 rounded-full border border-sky-600 px-3 py-1 text-xs font-semibold text-sky-600 transition-[background-color,box-shadow,transform] hover:bg-sky-50 hover:shadow-[inset_0_0_0_1px_var(--color-sky-700)] active:scale-[0.98] disabled:opacity-40 dark:border-sky-300 dark:text-sky-300 dark:hover:bg-sky-300/10';
export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-[background-color,transform] hover:bg-sky-700 active:scale-[0.98] disabled:opacity-40 dark:bg-sky-300 dark:text-neutral-950 dark:hover:bg-sky-200';
export const btnGhost =
  'inline-flex items-center justify-center gap-1 rounded-full p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.96] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100';
export const input =
  'w-full rounded-md border border-neutral-400 bg-white px-2.5 py-1.5 text-sm outline-none transition-shadow focus:border-sky-600 focus:shadow-[0_0_0_1px_var(--color-sky-600)] dark:border-neutral-500 dark:bg-neutral-900 dark:focus:border-sky-300 dark:focus:shadow-[0_0_0_1px_var(--color-sky-300)]';
