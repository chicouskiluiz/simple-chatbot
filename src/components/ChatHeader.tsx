"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { ChatSettingsDialog } from "./ChatSettingsDialog";
import { ImageQueue } from "./ImageQueue";
import type { Chat } from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import type { OllamaModel } from "@/lib/ollama/client";

interface ChatHeaderProps {
  chat: Chat;
  models: OllamaModel[];
}

export function ChatHeader({ chat, models }: ChatHeaderProps) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <header className="border-b border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h1 className="truncate text-sm font-medium text-zinc-200">
            {chat.title || t("chat.untitled")}
          </h1>
          <ImageQueue chatId={chat.id} />
        </div>

        <span className="max-w-56 truncate text-xs text-zinc-500">
          {chat.model || t("chat.noModel")}
        </span>

        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
        >
          <SlidersHorizontal size={14} />
          {t("chat.settings")}
        </button>
      </div>

      {open && (
        <ChatSettingsDialog chat={chat} models={models} onClose={() => setOpen(false)} />
      )}
    </header>
  );
}
