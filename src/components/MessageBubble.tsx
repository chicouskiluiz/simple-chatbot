"use client";

import { ChevronDown, ChevronRight, Pencil, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Message } from "@/lib/db";
import { useT } from "@/lib/i18n";
import { MessageStats } from "./MessageStats";

interface MessageBubbleProps {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
  onRevert?: () => void;
  onEdit?: (content: string) => void;
  onDelete?: () => void;
}

const ACTION_CLASS =
  "rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 focus-visible:text-zinc-200 focus-visible:outline-none";

const ICON_SIZE = 15;

export function MessageBubble({
  message,
  streaming,
  onRegenerate,
  onRevert,
  onEdit,
  onDelete,
}: MessageBubbleProps) {
  const t = useT();
  const [showThinking, setShowThinking] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] rounded-2xl rounded-br-md bg-zinc-800 px-4 py-2.5 text-zinc-100 whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  const editing = draft !== null;

  const saveEdit = () => {
    const value = draft?.trim();
    if (!value) return;
    if (value !== message.content) onEdit?.(value);
    setDraft(null);
  };

  const showActions =
    !editing && (onRegenerate || onEdit || onRevert || onDelete || message.stats);

  return (
    <div className="flex flex-col gap-2">
      {message.thinking && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60">
          <button
            onClick={() => setShowThinking((v) => !v)}
            className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-zinc-500 transition hover:text-zinc-300"
          >
            {showThinking ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span>{t("chat.thinking")}</span>
          </button>
          {showThinking && (
            <p className="border-t border-zinc-800 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-400">
              {message.thinking}
            </p>
          )}
        </div>
      )}

      {editing ? (
        <div className="flex flex-col gap-2">
          <textarea
            ref={editorRef}
            autoFocus
            value={draft}
            aria-label={t("chat.edit")}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDraft(null);
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                saveEdit();
              }
            }}
            className="max-h-[60vh] w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveEdit}
              disabled={!draft.trim()}
              className="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("common.save")}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              {t("common.cancel")}
            </button>
            <span className="text-xs text-zinc-600">{t("chat.editHint")}</span>
          </div>
        </div>
      ) : (
        <div className="prose-chat max-w-none text-zinc-100">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          {streaming && (
            <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-zinc-400" />
          )}
        </div>
      )}

      {showActions && (
        <div className="flex items-center gap-1">
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label={t("chat.regenerate")}
              title={t("chat.regenerate")}
              className={ACTION_CLASS}
            >
              <RotateCcw size={ICON_SIZE} />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => setDraft(message.content)}
              aria-label={t("chat.edit")}
              title={t("chat.edit")}
              className={ACTION_CLASS}
            >
              <Pencil size={ICON_SIZE} />
            </button>
          )}
          {onRevert && (
            <button
              type="button"
              onClick={onRevert}
              aria-label={t("chat.revert")}
              title={t("chat.revert")}
              className={ACTION_CLASS}
            >
              <Undo2 size={ICON_SIZE} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={t("chat.delete")}
              title={t("chat.delete")}
              className={`${ACTION_CLASS} hover:text-red-400`}
            >
              <Trash2 size={ICON_SIZE} />
            </button>
          )}
          {message.stats && <MessageStats stats={message.stats} />}
        </div>
      )}
    </div>
  );
}
