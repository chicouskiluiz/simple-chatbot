"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n/translate";
import { eraseLocalData } from "@/lib/storage/erase";

export function EraseDataSection() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleErase = async () => {
    if (!window.confirm(t("erase.confirm"))) return;
    setBusy(true);
    setError("");
    try {
      await eraseLocalData();
    } catch (cause) {
      setBusy(false);
      setError(t("erase.failed", { reason: String(cause) }));
      return;
    }
    window.location.reload();
  };

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-zinc-100">{t("settings.sectionErase")}</h2>
        <p className="mt-1 text-xs text-zinc-500">{t("erase.hint")}</p>
      </div>

      <button
        onClick={handleErase}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg border border-red-900 px-3 py-2 text-sm text-red-400 transition hover:bg-red-950 disabled:opacity-50"
      >
        <Trash2 size={16} />
        {busy ? t("erase.erasing") : t("erase.button")}
      </button>

      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  );
}
