import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "@/lib/storage/store";

interface Prefs {
  baseUrl: string;
  model: string;
}

const DEFAULTS: Prefs = { baseUrl: "http://localhost:11434", model: "" };

function fakeLocalStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key);
    }),
    raw: data,
  };
}

function useStorage(storage: ReturnType<typeof fakeLocalStorage>) {
  vi.stubGlobal("window", { localStorage: storage });
  return storage;
}

let counter = 0;

function freshKey() {
  counter += 1;
  return `test:key:${counter}`;
}

beforeEach(() => {
  useStorage(fakeLocalStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getSnapshot", () => {
  it("returns the defaults when nothing is stored", () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getSnapshot()).toEqual(DEFAULTS);
  });

  it("returns the same reference across calls, or React would re-render forever", () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it("keeps the reference stable after a read of stored values", () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "qwen" }) }));
    const store = createStore(key, DEFAULTS);

    expect(store.getSnapshot()).toBe(store.getSnapshot());
    expect(store.getSnapshot().model).toBe("qwen");
  });

  it("merges stored values over the defaults", () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "qwen" }) }));
    const store = createStore(key, DEFAULTS);

    expect(store.getSnapshot()).toEqual({ baseUrl: DEFAULTS.baseUrl, model: "qwen" });
  });

  it("falls back to the defaults on corrupted JSON", () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: "{not json" }));
    const store = createStore(key, DEFAULTS);

    expect(store.getSnapshot()).toEqual(DEFAULTS);
  });

  it("falls back to the defaults when localStorage throws", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {},
      },
    });
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getSnapshot()).toEqual(DEFAULTS);
  });

  it("reads localStorage only once, then serves the cached snapshot", () => {
    const key = freshKey();
    const storage = useStorage(fakeLocalStorage());
    const store = createStore(key, DEFAULTS);

    store.getSnapshot();
    store.getSnapshot();

    expect(storage.getItem).toHaveBeenCalledTimes(1);
  });
});

describe("getServerSnapshot", () => {
  it("always returns the defaults, so static HTML and hydration agree", () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "qwen" }) }));
    const store = createStore(key, DEFAULTS);

    expect(store.getServerSnapshot()).toEqual(DEFAULTS);
  });

  it("returns a stable reference", () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getServerSnapshot()).toBe(store.getServerSnapshot());
  });
});

describe("normalize", () => {
  it("can rewrite what came from disk", () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "bogus" }) }));
    const store = createStore(key, DEFAULTS, (stored) => ({
      ...DEFAULTS,
      ...stored,
      model: stored.model === "bogus" ? "fixed" : (stored.model ?? ""),
    }));

    expect(store.getSnapshot().model).toBe("fixed");
  });

  it("runs even when there is nothing stored, allowing a dynamic default", () => {
    const store = createStore(freshKey(), DEFAULTS, () => ({ ...DEFAULTS, model: "detected" }));

    expect(store.getSnapshot().model).toBe("detected");
  });
});

describe("set", () => {
  it("applies a partial change and keeps the rest", () => {
    const store = createStore(freshKey(), DEFAULTS);

    store.set({ model: "qwen" });

    expect(store.getSnapshot()).toEqual({ baseUrl: DEFAULTS.baseUrl, model: "qwen" });
  });

  it("produces a new reference so React notices the change", () => {
    const store = createStore(freshKey(), DEFAULTS);
    const before = store.getSnapshot();

    store.set({ model: "qwen" });

    expect(store.getSnapshot()).not.toBe(before);
  });

  it("writes the whole state to localStorage", () => {
    const key = freshKey();
    const storage = useStorage(fakeLocalStorage());
    const store = createStore(key, DEFAULTS);

    store.set({ model: "qwen" });

    expect(JSON.parse(storage.raw.get(key) as string)).toEqual({
      baseUrl: DEFAULTS.baseUrl,
      model: "qwen",
    });
  });

  it("still updates memory when localStorage refuses to write", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("quota exceeded");
        },
      },
    });
    const store = createStore(freshKey(), DEFAULTS);

    expect(() => store.set({ model: "qwen" })).not.toThrow();
    expect(store.getSnapshot().model).toBe("qwen");
  });
});

describe("subscribe", () => {
  it("notifies listeners on set", () => {
    const store = createStore(freshKey(), DEFAULTS);
    const listener = vi.fn();
    store.subscribe(listener);

    store.set({ model: "qwen" });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("notifies every listener", () => {
    const store = createStore(freshKey(), DEFAULTS);
    const first = vi.fn();
    const second = vi.fn();
    store.subscribe(first);
    store.subscribe(second);

    store.set({ model: "qwen" });

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stops notifying after unsubscribe", () => {
    const store = createStore(freshKey(), DEFAULTS);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.set({ model: "qwen" });

    expect(listener).not.toHaveBeenCalled();
  });

  it("sees the new snapshot when notified", () => {
    const store = createStore(freshKey(), DEFAULTS);
    const seen: string[] = [];
    store.subscribe(() => seen.push(store.getSnapshot().model));

    store.set({ model: "qwen" });

    expect(seen).toEqual(["qwen"]);
  });
});
