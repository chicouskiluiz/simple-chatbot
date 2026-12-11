"use client";

import { ArrowUp, ChevronsRight, ImagePlus, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/translate";

interface ComposerProps {
  disabled?: boolean;
  streaming?: boolean;
  canContinue?: boolean;
  onSend: (text: string) => void;
  onGenerateImage: (text: string) => void;
  onContinue: () => void;
  onStop: () => void;
}

export function Composer({
  disabled,
  streaming,
  canContinue,
  onSend,
  onGenerateImage,
  onContinue,
  onStop,
}: ComposerProps) {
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

  const generateImage = () => {
    const value = text.trim();
    if (!value || streaming) return;
    onGenerateImage(value);
    setText("");
  };

  const empty = !text.trim();
  const showContinue = empty && !disabled && canContinue;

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

        {!streaming && (
          <button
            type="button"
            onClick={generateImage}
            disabled={empty}
            title={t("composer.generateImage")}
            aria-label={t("composer.generateImage")}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-400"
          >
            <ImagePlus size={16} />
          </button>
        )}

        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            title={t("composer.stop")}
            aria-label={t("composer.stop")}
            className="rounded-lg bg-zinc-700 p-1.5 text-zinc-100 transition hover:bg-zinc-600"
          >
            <Square size={16} fill="currentColor" />
          </button>
        ) : showContinue ? (
          <button
            type="button"
            onClick={onContinue}
            title={t("composer.continue")}
            aria-label={t("composer.continue")}
            className="flex items-center gap-1 rounded-lg bg-zinc-700 py-1.5 pr-2.5 pl-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-600"
          >
            <ChevronsRight size={16} />
            {t("composer.continue")}
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={disabled || empty}
            title={t("composer.send")}
            aria-label={t("composer.send")}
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
