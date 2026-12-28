"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Copy, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ChatConfigFields } from "./ChatConfigFields";
import { ImagePromptFields } from "./ImagePromptFields";
import { ProfileSummary } from "./ProfileSummary";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import { EMPTY_IMAGE_PROMPTS } from "@/lib/image/prompt";
import {
  createProfile,
  db,
  deleteProfile,
  duplicateProfile,
  updateProfile,
  type Profile,
} from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import {
  configFromProfile,
  normalizeConfig,
  normalizeProfileName,
  type ChatConfig,
} from "@/lib/profiles/profileConfig";
import {
  parseProfileFile,
  profileFileName,
  toProfileFile,
  type ImportErrorCode,
} from "@/lib/profiles/profileFile";
import type { MessageKey } from "@/lib/i18n/translate";
import type { OllamaModel } from "@/lib/ollama/client";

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

interface Duplicate {
  source: Profile;
  name: string;
}

interface ImportReport {
  imported: number;
  skipped: { file: string; reason: ImportErrorCode }[];
}

const IMPORT_ERRORS: Record<ImportErrorCode, MessageKey> = {
  notJson: "profile.errNotJson",
  notProfile: "profile.errNotProfile",
  unsupportedVersion: "profile.errUnsupportedVersion",
  badField: "profile.errBadField",
};

export function ProfilesDialog({ models, defaultModel, onClose }: ProfilesDialogProps) {
  const t = useT();
  const profiles = useLiveQuery(() => db.profiles.orderBy("updatedAt").reverse().toArray(), [], []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        imagePrompts: EMPTY_IMAGE_PROMPTS,
      },
    });

  const startEdit = (profile: Profile) =>
    setDraft({ id: profile.id, name: profile.name, config: configFromProfile(profile) });

  const startDuplicate = (profile: Profile) =>
    setDuplicate({ source: profile, name: t("profile.duplicateName", { name: profile.name }) });

  const handleExport = (profile: Profile) => {
    const blob = new Blob([`${JSON.stringify(toProfileFile(profile), null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = profileFileName(profile.name);
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (files: FileList) => {
    const next: ImportReport = { imported: 0, skipped: [] };

    for (const file of Array.from(files)) {
      let text: string;
      try {
        text = await file.text();
      } catch {
        next.skipped.push({ file: file.name, reason: "notJson" });
        continue;
      }

      const parsed = parseProfileFile(text);
      if (!parsed.ok) {
        next.skipped.push({ file: file.name, reason: parsed.reason });
        continue;
      }

      const { name, model, systemPrompt, options, imagePrompts } = parsed.profile;
      await createProfile(
        normalizeProfileName(name, t("profile.untitled")),
        model,
        systemPrompt,
        options,
        imagePrompts,
      );
      next.imported += 1;
    }

    setReport(next);
  };

  const handleDelete = async (profile: Profile) => {
    if (!window.confirm(t("profile.deleteConfirm", { name: profile.name }))) return;
    await deleteProfile(profile.id);
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    const name = normalizeProfileName(draft.name, t("profile.untitled"));
    const { model, systemPrompt, options, imagePrompts } = normalizeConfig(draft.config);

    if (draft.id) {
      await updateProfile(draft.id, { name, model, systemPrompt, options, imagePrompts });
    } else {
      await createProfile(name, model, systemPrompt, options, imagePrompts);
    }
    setDraft(null);
  };

  const handleSaveDuplicate = async () => {
    if (!duplicate) return;
    const { source, name } = duplicate;
    setDuplicate(null);
    await duplicateProfile(
      source.id,
      normalizeProfileName(name, t("profile.duplicateName", { name: source.name })),
    );
  };

  const isForm = Boolean(draft || duplicate);

  const closeForm = () => {
    setDraft(null);
    setDuplicate(null);
  };

  const heading = () => {
    if (duplicate) return t("profile.duplicate");
    if (draft) return draft.id ? t("profile.edit") : t("profile.new");
    return t("profile.title");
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
          <h2 className="text-lg font-semibold">{heading()}</h2>
          {!isForm && (
            <div className="flex shrink-0 items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) handleImport(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                title={t("profile.import")}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
              >
                <Upload size={16} />
                {t("profile.import")}
              </button>
            <button
              onClick={startNew}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
            >
              <Plus size={16} />
              {t("profile.new")}
            </button>
            </div>
          )}
        </div>

        {duplicate ? (
          <div className="px-5 py-4">
            <label htmlFor="duplicate-name" className="mb-1.5 block text-sm text-zinc-400">
              {t("profile.name")}
            </label>
            <input
              id="duplicate-name"
              autoFocus
              value={duplicate.name}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setDuplicate({ ...duplicate, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) handleSaveDuplicate();
              }}
              placeholder={t("profile.namePlaceholder")}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            />
            <p className="mt-2 text-xs text-zinc-500">
              {t("profile.duplicateHint", { name: duplicate.source.name })}
            </p>
          </div>
        ) : draft ? (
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
            <ImagePromptFields
              prompts={draft.config.imagePrompts}
              onChange={(imagePrompts) =>
                setDraft({ ...draft, config: { ...draft.config, imagePrompts } })
              }
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {report && (
              <div className="mb-3 rounded-lg border border-zinc-800 bg-zinc-800/40 px-3 py-2">
                <p className="text-xs text-zinc-300">
                  {report.imported === 0
                    ? t("profile.importNone")
                    : t(report.imported === 1 ? "profile.importedOne" : "profile.importedOther", {
                        count: report.imported,
                      })}
                </p>
                {report.skipped.map((skip) => (
                  <p key={skip.file} className="mt-1 text-xs text-amber-500/90">
                    {t("profile.importSkipped", {
                      file: skip.file,
                      reason: t(IMPORT_ERRORS[skip.reason]),
                    })}
                  </p>
                ))}
              </div>
            )}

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
                      onClick={() => handleExport(profile)}
                      aria-label={t("profile.export")}
                      title={t("profile.export")}
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-zinc-200 group-hover:opacity-100"
                    >
                      <Download size={15} />
                    </button>
                    <button
                      onClick={() => startEdit(profile)}
                      aria-label={t("profile.edit")}
                      title={t("profile.edit")}
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-zinc-200 group-hover:opacity-100"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => startDuplicate(profile)}
                      aria-label={t("profile.duplicate")}
                      title={t("profile.duplicate")}
                      className="rounded p-1.5 text-zinc-500 opacity-0 transition hover:text-zinc-200 group-hover:opacity-100"
                    >
                      <Copy size={15} />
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
            onClick={isForm ? closeForm : onClose}
            className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
          >
            {isForm ? t("common.cancel") : t("common.close")}
          </button>
          {isForm && (
            <button
              onClick={duplicate ? handleSaveDuplicate : handleSaveDraft}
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
