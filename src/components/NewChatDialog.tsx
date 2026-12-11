"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { ProfileSummary } from "./ProfileSummary";
import { db, type Profile } from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import type { OllamaModel } from "@/lib/ollama/client";

interface NewChatDialogProps {
  models: OllamaModel[];
  onCreate: (profile: Profile | null) => void;
  onClose: () => void;
}

export function NewChatDialog({ models, onCreate, onClose }: NewChatDialogProps) {
  const t = useT();
  const profiles = useLiveQuery(() => db.profiles.orderBy("updatedAt").reverse().toArray(), [], []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const available = models.map((m) => m.name);
  const selected = profiles.find((p) => p.id === selectedId) ?? null;

  const rowClass = (active: boolean) =>
    `w-full rounded-lg border px-3 py-2.5 text-left transition ${
      active
        ? "border-zinc-500 bg-zinc-800"
        : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/60"
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-zinc-800 px-5 py-4">
          <h2 className="text-lg font-semibold">{t("sidebar.newChat")}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{t("profile.choose")}</p>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-5 py-4">
          <button type="button" onClick={() => setSelectedId(null)} className={rowClass(!selected)}>
            <p className="text-sm text-zinc-200">{t("profile.none")}</p>
            <span className="text-xs text-zinc-500">{t("profile.noneHint")}</span>
          </button>

          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              onDoubleClick={() => onCreate(profile)}
              onClick={() => setSelectedId(profile.id)}
              className={rowClass(profile.id === selectedId)}
            >
              <p className="truncate text-sm text-zinc-200">{profile.name}</p>
              <ProfileSummary profile={profile} available={available} />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-5 py-4">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={() => onCreate(selected)}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
          >
            {t("profile.create")}
          </button>
        </div>
      </div>
    </div>
  );
}
