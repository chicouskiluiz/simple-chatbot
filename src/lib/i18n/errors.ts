"use client";

import { useCallback } from "react";
import { useT } from "./translate";
import { ForgeError } from "../forge/client";
import { OllamaError } from "../ollama/client";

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
      if (error instanceof ForgeError) {
        switch (error.code) {
          case "unreachable":
            return t("error.forgeUnreachable");
          case "status":
            return t("error.forgeStatus", { status: error.status ?? "?" });
          case "empty":
            return t("error.forgeEmpty");
          case "server":
            return error.message;
        }
      }
      return error instanceof Error ? error.message : String(error);
    },
    [t],
  );
}
