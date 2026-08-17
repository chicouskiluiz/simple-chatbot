"use client";

import { useCallback, useSyncExternalStore } from "react";
import { createStore } from "./store";

export interface Settings {
  baseUrl: string;
  defaultModel: string;
  /** Vazio significa "usar o prompt padrão traduzido" (`prompt.default`). */
  defaultSystemPrompt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "http://192.168.1.4:11434",
  defaultModel: "",
  defaultSystemPrompt: "",
};

const store = createStore<Settings>("simple-chatbot:settings", DEFAULT_SETTINGS);

export function useSettings() {
  const settings = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const save = useCallback((changes: Partial<Settings>) => store.set(changes), []);
  return { settings, save };
}
