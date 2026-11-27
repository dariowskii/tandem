/** Sostituto di wxt/utils/storage per l'anteprima: memoria + localStorage, con watch. */
type Listener<T> = (v: T, old: T | null) => void;
const listeners = new Map<string, Set<Listener<unknown>>>();

function read(key: string): unknown {
  const raw = localStorage.getItem(`preview:${key}`);
  return raw == null ? undefined : JSON.parse(raw);
}

export const storage = {
  defineItem<T>(key: string, opts: { fallback: T }) {
    return {
      key,
      async getValue(): Promise<T> {
        const v = read(key);
        return (v === undefined ? opts.fallback : v) as T;
      },
      async setValue(v: T) {
        const old = read(key) as T | null;
        localStorage.setItem(`preview:${key}`, JSON.stringify(v));
        listeners.get(key)?.forEach((l) => l(v, old));
      },
      watch(cb: Listener<T>) {
        if (!listeners.has(key)) listeners.set(key, new Set());
        listeners.get(key)!.add(cb as Listener<unknown>);
        return () => listeners.get(key)!.delete(cb as Listener<unknown>);
      },
    };
  },
};
export type WxtStorageItem<T, _M> = ReturnType<typeof storage.defineItem<T>>;
