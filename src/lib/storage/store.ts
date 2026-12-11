export interface PersistentStore<T extends object> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (changes: Partial<T>) => void;
}

export function createStore<T extends object>(
  storageKey: string,
  defaults: T,
  normalize: (stored: Partial<T>) => T = (stored) => ({ ...defaults, ...stored }),
): PersistentStore<T> {
  const listeners = new Set<() => void>();
  let snapshot: T | null = null;

  function read(): T {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return normalize(raw ? (JSON.parse(raw) as Partial<T>) : {});
    } catch {
      return normalize({});
    }
  }

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },

    getSnapshot() {
      snapshot ??= read();
      return snapshot;
    },

    getServerSnapshot() {
      return defaults;
    },

    set(changes) {
      snapshot = { ...this.getSnapshot(), ...changes };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
      } catch {}
      for (const listener of listeners) listener();
    },
  };
}
