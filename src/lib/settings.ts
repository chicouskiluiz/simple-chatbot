"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_SYSTEM_PROMPT } from "./db";

export interface Settings {
  baseUrl: string;
  defaultModel: string;
  defaultSystemPrompt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: "http://192.168.1.4:11434",
  defaultModel: "",
  defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
};

const STORAGE_KEY = "simple-chatbot:settings";

/**
 * Store fora do React, lido via `useSyncExternalStore`: o HTML estático é
 * gerado sem `localStorage`, então o snapshot do servidor precisa ser o
 * default e o valor real entra depois da hidratação.
 */
const listeners = new Set<() => void>();
let snapshot: Settings | null = null;

function read(): Settings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getSnapshot(): Settings {
  // A referência precisa ser estável entre chamadas, senão o React re-renderiza sem parar.
  snapshot ??= read();
  return snapshot;
}

function getServerSnapshot(): Settings {
  return DEFAULT_SETTINGS;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function write(changes: Partial<Settings>) {
  snapshot = { ...getSnapshot(), ...changes };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Sem localStorage (aba privada, cota cheia): segue só em memória.
  }
  for (const listener of listeners) listener();
}

export function useSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const save = useCallback((changes: Partial<Settings>) => write(changes), []);
  return { settings, save };
}
