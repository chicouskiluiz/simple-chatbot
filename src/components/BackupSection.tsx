"use client";

import { useRef, useState } from "react";
import { useT, type MessageKey } from "@/lib/i18n/translate";
import {
  BackupError,
  backupFileName,
  createBackup,
  restoreBackup,
  type BackupErrorCode,
} from "@/lib/backup/backup";

const BUTTON_CLASS =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50";

const ERRORS: Record<BackupErrorCode, MessageKey> = {
  notJson: "backup.errNotJson",
  notBackup: "backup.errNotBackup",
  unsupportedVersion: "backup.errUnsupportedVersion",
  newerDatabase: "backup.errNewerDatabase",
  badTable: "backup.errBadTable",
};

type Status = { state: "idle" | "busy" | "ok" | "fail"; msg: string };

export function BackupSection() {
  const t = useT();
  const [status, setStatus] = useState<Status>({ state: "idle", msg: "" });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    setStatus({ state: "busy", msg: "" });
    const text = await createBackup();
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName(new Date());
    link.click();
    URL.revokeObjectURL(url);
    setStatus({ state: "ok", msg: t("backup.exported") });
  };

  const handleImport = async (file: File) => {
    if (!window.confirm(t("backup.importConfirm"))) return;
    setStatus({ state: "busy", msg: t("backup.importing") });
    try {
      await restoreBackup(await file.text());
    } catch (error) {
      const reason = error instanceof BackupError ? t(ERRORS[error.code]) : String(error);
      setStatus({ state: "fail", msg: t("backup.failed", { file: file.name, reason }) });
      return;
    }
    window.location.reload();
  };

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-zinc-100">{t("settings.sectionBackup")}</h2>
        <p className="mt-1 text-xs text-zinc-500">{t("backup.hint")}</p>
      </div>

      <div className="flex gap-2">
        <button onClick={handleExport} disabled={status.state === "busy"} className={BUTTON_CLASS}>
          {t("backup.export")}
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={status.state === "busy"}
          className={BUTTON_CLASS}
        >
          {t("backup.import")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void handleImport(file);
          }}
        />
      </div>

      {(status.state === "ok" || status.state === "fail" || status.state === "busy") &&
        status.msg && (
          <p className={`text-xs ${status.state === "fail" ? "text-red-400" : "text-emerald-400"}`}>
            {status.msg}
          </p>
        )}
    </section>
  );
}
