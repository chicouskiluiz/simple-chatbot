"use client";

import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";

interface ComposerProps {
  disabled?: boolean;
  streaming?: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function Composer({ disabled, streaming, onSend, onStop }: ComposerProps) {
  const t = useT();
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const submit = () => {
    const value = text.trim();
    if (!value || disabled || streaming) return;
    onSend(value);
    setText("");
  };

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-4 py-3">
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-2 focus-within:border-zinc-600">
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={t(disabled ? "composer.placeholderDisabled" : "composer.placeholder")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-50 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-zinc-600 disabled:cursor-not-allowed"
        />
        {streaming ? (
          <button
            onClick={onStop}
            title={t("composer.stop")}
            className="rounded-lg bg-zinc-700 p-1.5 text-zinc-100 transition hover:bg-zinc-600"
          >
            <Square size={16} fill="currentColor" />
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={disabled || !text.trim()}
            title={t("composer.send")}
            className="rounded-lg bg-zinc-100 p-1.5 text-zinc-900 transition hover:bg-white disabled:opacity-30"
          >
            <ArrowUp size={16} />
          </button>
        )}
      </div>
      <p className="mx-auto mt-1.5 max-w-3xl text-center text-xs text-zinc-600">
        {t("composer.hint")}
      </p>
    </div>
  );
}
