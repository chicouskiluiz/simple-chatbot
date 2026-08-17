"use client";

import { useCallback, useSyncExternalStore } from "react";
import { en } from "./locales/en";
import { pt, type MessageKey, type Messages } from "./locales/pt";
import { createStore } from "./store";

/** Idiomas oferecidos, com o rótulo que aparece no seletor. */
export const LOCALES = {
  pt: "Português",
  en: "English",
} as const;

export type Locale = keyof typeof LOCALES;

/** Idioma do HTML estático — trocar isto pede trocar `lang` em `layout.tsx`. */
export const DEFAULT_LOCALE: Locale = "pt";

const DICTIONARIES: Record<Locale, Messages> = { pt, en };

/** `pt-BR`, `pt`, `PT` → `pt`. */
export function toLocale(tag: string | undefined | null): Locale | null {
  const base = tag?.toLowerCase().split("-")[0];
  return base && base in LOCALES ? (base as Locale) : null;
}

/** Na primeira visita, segue o idioma do navegador. */
function detect(): Locale {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  for (const tag of navigator.languages ?? [navigator.language]) {
    const locale = toLocale(tag);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
}

const store = createStore<{ locale: Locale }>(
  "simple-chatbot:locale",
  { locale: DEFAULT_LOCALE },
  (stored) => ({ locale: toLocale(stored.locale) ?? detect() }),
);

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>) {
  const template = DICTIONARIES[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function useLocale() {
  const { locale } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const setLocale = useCallback((next: Locale) => store.set({ locale: next }), []);
  return { locale, setLocale };
}

/** Hook de tradução: `t("chat.thinking")`, `t("error.status", { status: 404 })`. */
export function useT(): Translate {
  const { locale } = useLocale();
  return useCallback<Translate>((key, params) => translate(locale, key, params), [locale]);
}
