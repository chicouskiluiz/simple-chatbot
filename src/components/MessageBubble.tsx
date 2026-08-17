"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Message } from "@/lib/db";
import { useT } from "@/lib/i18n";
import { MessageStats } from "./MessageStats";

interface MessageBubbleProps {
  message: Message;
  streaming?: boolean;
  onResend?: () => void;
}

export function MessageBubble({ message, streaming, onResend }: MessageBubbleProps) {
  const t = useT();
  const [showThinking, setShowThinking] = useState(false);
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="group flex justify-end gap-2">
        {onResend && (
          <button
            onClick={onResend}
            title={t("chat.resend")}
            className="self-center rounded p-1.5 text-zinc-600 opacity-0 transition hover:text-zinc-300 group-hover:opacity-100"
          >
            ↻
          </button>
        )}
        <div className="max-w-[75%] rounded-2xl rounded-br-md bg-zinc-800 px-4 py-2.5 text-zinc-100 whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {message.thinking && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60">
          <button
            onClick={() => setShowThinking((v) => !v)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-500 transition hover:text-zinc-300"
          >
            <span>{showThinking ? "▾" : "▸"}</span>
            <span>{t("chat.thinking")}</span>
          </button>
          {showThinking && (
            <p className="border-t border-zinc-800 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-400">
              {message.thinking}
            </p>
          )}
        </div>
      )}

      <div className="prose-chat max-w-none text-zinc-100">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        {streaming && (
          <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-zinc-400" />
        )}
      </div>

      {message.stats && <MessageStats stats={message.stats} />}
    </div>
  );
}
