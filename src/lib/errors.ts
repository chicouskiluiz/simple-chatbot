"use client";

import { useCallback } from "react";
import { useT } from "./i18n";
import { OllamaError } from "./ollama";

/** Traduz uma falha para o idioma atual; erros vindos do Ollama passam intactos. */
export function useDescribeError() {
  const t = useT();

  return useCallback(
    (error: unknown): string => {
      if (error instanceof OllamaError) {
        switch (error.code) {
          case "unreachable":
            return t("error.unreachable");
          case "status":
            return t("error.status", { status: error.status ?? "?" });
          case "empty":
            return t("error.empty");
          case "server":
            return error.message;
        }
      }
      return error instanceof Error ? error.message : String(error);
    },
    [t],
  );
}
