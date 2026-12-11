"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/translate";

interface MessageEditorProps {
  content: string;
  label: string;
  onSubmit: (content: string) => void;
  onCancel: () => void;
}

export function MessageEditor({ content, label, onSubmit, onCancel }: MessageEditorProps) {
  const t = useT();
  const [draft, setDraft] = useState(content);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    onSubmit(value);
  };

  return (
    <div className="flex flex-col gap-2">
      <textarea
        ref={editorRef}
        autoFocus
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        className="max-h-[60vh] w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-zinc-500"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={!draft.trim()}
          className="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t("common.save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
        >
          {t("common.cancel")}
        </button>
        <span className="text-xs text-zinc-600">{t("chat.editHint")}</span>
      </div>
    </div>
  );
}
