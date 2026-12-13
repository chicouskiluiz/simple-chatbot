import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/database";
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

async function stored(key: string) {
  return (await db.settings.get(key))?.value;
}

beforeEach(async () => {
  await db.settings.clear();
  useStorage(fakeLocalStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getSnapshot", () => {
  it("serves the defaults until the store is loaded", () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getSnapshot()).toEqual(DEFAULTS);
  });

  it("returns the same reference across calls, or React would re-render forever", async () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getSnapshot()).toBe(store.getSnapshot());
    await store.load();
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it("merges stored values over the defaults once loaded", async () => {
    const key = freshKey();
    await db.settings.put({ key, value: { model: "qwen" } });
    const store = createStore(key, DEFAULTS);

    await store.load();

    expect(store.getSnapshot()).toEqual({ baseUrl: DEFAULTS.baseUrl, model: "qwen" });
  });

  it("notifies listeners when the load finishes", async () => {
    const store = createStore(freshKey(), DEFAULTS);
    const listener = vi.fn();
    store.subscribe(listener);

    await store.load();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("loads only once", async () => {
    const key = freshKey();
    const store = createStore(key, DEFAULTS);

    await store.load();
    await db.settings.put({ key, value: { model: "late" } });
    await store.load();

    expect(store.getSnapshot().model).toBe("");
  });
});

describe("getServerSnapshot", () => {
  it("always returns the defaults, so static HTML and hydration agree", async () => {
    const key = freshKey();
    await db.settings.put({ key, value: { model: "qwen" } });
    const store = createStore(key, DEFAULTS);
    await store.load();

    expect(store.getServerSnapshot()).toEqual(DEFAULTS);
  });

  it("returns a stable reference", () => {
    const store = createStore(freshKey(), DEFAULTS);

    expect(store.getServerSnapshot()).toBe(store.getServerSnapshot());
  });
});

describe("normalize", () => {
  it("can rewrite what came from disk", async () => {
    const key = freshKey();
    await db.settings.put({ key, value: { model: "bogus" } });
    const store = createStore(key, DEFAULTS, (value) => ({
      ...DEFAULTS,
      ...value,
      model: value.model === "bogus" ? "fixed" : (value.model ?? ""),
    }));

    await store.load();

    expect(store.getSnapshot().model).toBe("fixed");
  });

  it("runs even when there is nothing stored, allowing a dynamic default", async () => {
    const store = createStore(freshKey(), DEFAULTS, () => ({ ...DEFAULTS, model: "detected" }));

    await store.load();

    expect(store.getSnapshot().model).toBe("detected");
  });
});

describe("migration from localStorage", () => {
  it("moves a legacy value into IndexedDB and removes the old key", async () => {
    const key = freshKey();
    const storage = useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "qwen" }) }));
    const store = createStore(key, DEFAULTS);

    await store.load();

    expect(store.getSnapshot().model).toBe("qwen");
    expect(await stored(key)).toEqual({ model: "qwen" });
    expect(storage.raw.has(key)).toBe(false);
  });

  it("prefers IndexedDB over a leftover legacy value", async () => {
    const key = freshKey();
    await db.settings.put({ key, value: { model: "new" } });
    useStorage(fakeLocalStorage({ [key]: JSON.stringify({ model: "old" }) }));
    const store = createStore(key, DEFAULTS);

    await store.load();

    expect(store.getSnapshot().model).toBe("new");
  });

  it("falls back to the defaults on corrupted legacy JSON", async () => {
    const key = freshKey();
    useStorage(fakeLocalStorage({ [key]: "{not json" }));
    const store = createStore(key, DEFAULTS);

    await store.load();

    expect(store.getSnapshot()).toEqual(DEFAULTS);
  });

  it("survives localStorage being unavailable", async () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
      },
    });
    const store = createStore(freshKey(), DEFAULTS);

    await store.load();

    expect(store.getSnapshot()).toEqual(DEFAULTS);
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

  it("writes the whole state to IndexedDB", async () => {
    const key = freshKey();
    const store = createStore(key, DEFAULTS);

    store.set({ model: "qwen" });

    await vi.waitFor(async () =>
      expect(await stored(key)).toEqual({ baseUrl: DEFAULTS.baseUrl, model: "qwen" }),
    );
  });

  it("persists across stores of the same key", async () => {
    const key = freshKey();
    const first = createStore(key, DEFAULTS);
    first.set({ model: "qwen" });
    await vi.waitFor(async () => expect(await stored(key)).toBeDefined());

    const second = createStore(key, DEFAULTS);
    await second.load();

    expect(second.getSnapshot().model).toBe("qwen");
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
