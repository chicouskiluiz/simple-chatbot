"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ChatConfigFields } from "./ChatConfigFields";
import { ProfileSummary } from "./ProfileSummary";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chatOptions";
import {
  createProfile,
  db,
  deleteProfile,
  updateProfile,
  type Profile,
} from "@/lib/db";
import { useT } from "@/lib/i18n";
import {
  configFromProfile,
  normalizeConfig,
  normalizeProfileName,
  type ChatConfig,
} from "@/lib/profiles";
import type { OllamaModel } from "@/lib/ollama";

interface ProfilesDialogProps {
  models: OllamaModel[];
  defaultModel: string;
  onClose: () => void;
}

interface Draft {
  id: string | null;
  name: string;
  config: ChatConfig;
}

export function ProfilesDialog({ models, defaultModel, onClose }: ProfilesDialogProps) {
  const t = useT();
  const profiles = useLiveQuery(() => db.profiles.orderBy("updatedAt").reverse().toArray(), [], []);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const available = models.map((m) => m.name);

  const startNew = () =>
    setDraft({
      id: null,
      name: "",
      config: {
        model: defaultModel || available[0] || "",
        systemPrompt: "",
        options: DEFAULT_CHAT_OPTIONS,
      },
    });

  const startEdit = (profile: Profile) =>
    setDraft({ id: profile.id, name: profile.name, config: configFromProfile(profile) });

  const handleDelete = async (profile: Profile) => {
    if (!window.confirm(t("profile.deleteConfirm", { name: profile.name }))) return;
    await deleteProfile(profile.id);
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    const name = normalizeProfileName(draft.name, t("profile.untitled"));
    const { model, systemPrompt, options } = normalizeConfig(draft.config);

    if (draft.id) {
      await updateProfile(draft.id, { name, model, systemPrompt, options });
    } else {
      await createProfile(name, model, systemPrompt, options);
    }
    setDraft(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <h2 className="text-lg font-semibold">
            {draft ? (draft.id ? t("profile.edit") : t("profile.new")) : t("profile.title")}
          </h2>
          {!draft && (
            <button
              onClick={startNew}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
            >
              <Plus size={16} />
              {t("profile.new")}
            </button>
          )}
        </div>

        {draft ? (
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <div>
              <label className="mb-1.5 block text-sm text-zinc-400">{t("profile.name")}</label>
              <input
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder={t("profile.namePlaceholder")}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
              />
            </div>

            <ChatConfigFields
              config={draft.config}
              models={models}
              scope="profile"
              onChange={(config) => setDraft({ ...draft, config })}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {profiles.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-zinc-400">{t("profile.empty")}</p>
                <p className="mx-auto mt-2 max-w-sm text-xs text-zinc-600">
                  {t("profile.emptyHint")}
                </p>
              </div>
            ) : (
              <ul className="space-y-1">
                {profiles.map((profile) => (
                  <li
                    key={profile.id}
                    className="group flex items-center gap-2 rounded-lg px-2 py-2 transition hover:bg-zinc-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-zinc-200">{profile.name}</p>
                      <ProfileSummary profile={profile} available={available} />
                    </div>
                    <button
                      onClick={() => startEdit(profile)}
                      aria-label={t("profile.edit")}
                      title={t("profile.edit")}
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-zinc-200 group-hover:opacity-100"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(profile)}
                      aria-label={t("profile.delete")}
                      title={t("profile.delete")}
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-5 py-4">
          <button
            onClick={draft ? () => setDraft(null) : onClose}
            className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
          >
            {draft ? t("common.cancel") : t("common.close")}
          </button>
          {draft && (
            <button
              onClick={handleSaveDraft}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
            >
              {t("common.save")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
