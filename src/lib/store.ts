/**
 * Store de preferências fora do React, persistida em `localStorage` e lida via
 * `useSyncExternalStore`.
 *
 * O HTML estático é gerado sem `localStorage`, então `getServerSnapshot`
 * devolve sempre os defaults; o valor real entra depois da hidratação.
 */
export interface PersistentStore<T extends object> {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (changes: Partial<T>) => void;
}

export function createStore<T extends object>(
  storageKey: string,
  defaults: T,
  /** Corrige o que veio do disco (valores inválidos, versões antigas, defaults dinâmicos). */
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
      // A referência precisa ser estável entre chamadas, senão o React re-renderiza sem parar.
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
      } catch {
        // Sem localStorage (aba privada, cota cheia): segue só em memória.
      }
      for (const listener of listeners) listener();
    },
  };
}
