import { db } from "../db/database";

export interface PersistentStore<T extends object> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (changes: Partial<T>) => void;
  load: () => Promise<void>;
}

const loaders: Array<() => Promise<void>> = [];
let loadingAll: Promise<void> | null = null;

export function loadStores(): Promise<void> {
  loadingAll ??= Promise.all(loaders.map((load) => load())).then(() => undefined);
  return loadingAll;
}

function takeLegacy(storageKey: string): unknown {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function dropLegacy(storageKey: string) {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {}
}

export function createStore<T extends object>(
  storageKey: string,
  defaults: T,
  normalize: (stored: Partial<T>) => T = (stored) => ({ ...defaults, ...stored }),
): PersistentStore<T> {
  const listeners = new Set<() => void>();
  let snapshot: T = defaults;
  let loading: Promise<void> | null = null;

  function notify() {
    for (const listener of listeners) listener();
  }

  async function readStored(): Promise<Partial<T>> {
    try {
      const row = await db.settings.get(storageKey);
      if (row) return row.value as Partial<T>;

      const legacy = takeLegacy(storageKey);
      if (legacy === undefined) return {};
      await db.settings.put({ key: storageKey, value: legacy });
      dropLegacy(storageKey);
      return legacy as Partial<T>;
    } catch {
      return {};
    }
  }

  const store: PersistentStore<T> = {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },

    getSnapshot() {
      return snapshot;
    },

    getServerSnapshot() {
      return defaults;
    },

    set(changes) {
      snapshot = { ...snapshot, ...changes };
      db.settings.put({ key: storageKey, value: snapshot }).catch(() => {});
      notify();
    },

    load() {
      loading ??= readStored().then((stored) => {
        try {
          snapshot = normalize(stored);
        } catch {
          snapshot = normalize({});
        }
        notify();
      });
      return loading;
    },
  };

  loaders.push(store.load);
  return store;
}
