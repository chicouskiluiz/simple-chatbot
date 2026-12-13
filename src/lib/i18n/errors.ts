"use client";

import { useCallback } from "react";
import { useT } from "./translate";
import { ComfyError } from "../comfyui/client";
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
      if (error instanceof ComfyError) {
        switch (error.code) {
          case "unreachable":
            return t("error.comfyUnreachable");
          case "status":
            return t("error.comfyStatus", { status: error.status ?? "?" });
          case "rejected":
            return t("error.comfyRejected", { message: error.message });
          case "failed":
            return t("error.comfyFailed", { message: error.message });
          case "empty":
            return t("error.comfyEmpty");
        }
      }
      return error instanceof Error ? error.message : String(error);
    },
    [t],
  );
}
