"use client";

import { BookmarkPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { ChatConfigFields } from "./ChatConfigFields";
import { ImagePromptFields } from "./ImagePromptFields";
import { createProfile, updateChat, type Chat } from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import { configFromChat, normalizeConfig, normalizeProfileName, type ChatConfig } from "@/lib/profiles/profileConfig";
import type { OllamaModel } from "@/lib/ollama/client";

interface ChatSettingsDialogProps {
  chat: Chat;
  models: OllamaModel[];
  onClose: () => void;
}

export function ChatSettingsDialog({ chat, models, onClose }: ChatSettingsDialogProps) {
  const t = useT();
  const [config, setConfig] = useState<ChatConfig>(() => configFromChat(chat));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = async () => {
    await updateChat(chat.id, normalizeConfig(config));
    onClose();
  };

  const handleSaveAsProfile = async () => {
    const answer = window.prompt(t("profile.saveAsPrompt"), chat.title || "");
    if (answer === null) return;

    const normalized = normalizeConfig(config);
    await createProfile(
      normalizeProfileName(answer, t("profile.untitled")),
      normalized.model,
      normalized.systemPrompt,
      normalized.options,
      normalized.imagePrompts,
    );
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
          <h2 className="text-lg font-semibold">{t("chat.settings")}</h2>
          <button
            onClick={handleSaveAsProfile}
            title={t("profile.saveAs")}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
          >
            <BookmarkPlus size={16} />
            {t("profile.saveAs")}
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <ChatConfigFields config={config} models={models} scope="chat" onChange={setConfig} />
          <ImagePromptFields
            prompts={config.imagePrompts}
            onChange={(imagePrompts) => setConfig({ ...config, imagePrompts })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-zinc-800 px-5 py-4">
          <p className="text-xs text-zinc-500">{t("chat.settingsHint")}</p>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
            >
              {t("common.cancel")}
            </button>
            <button
              onClick={handleSave}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
