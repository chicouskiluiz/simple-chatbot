"use client";

import { useT, type MessageKey } from "@/lib/i18n/translate";
import type { ImagePrompts } from "@/lib/image/prompt";

interface ImagePromptFieldsProps {
  prompts: ImagePrompts;
  onChange: (prompts: ImagePrompts) => void;
}

const FIELDS: [keyof ImagePrompts, MessageKey][] = [
  ["complementaryPrompt", "settings.imageComplement"],
  ["negativePrompt", "settings.imageNegative"],
];

export function ImagePromptFields({ prompts, onChange }: ImagePromptFieldsProps) {
  const t = useT();

  return (
    <section className="space-y-5 border-t border-zinc-800 pt-5">
      <div>
        <h3 className="text-sm font-medium text-zinc-200">{t("imagePrompts.title")}</h3>
        <p className="mt-1 text-xs text-zinc-500">{t("imagePrompts.hint")}</p>
      </div>

      {FIELDS.map(([key, label]) => (
        <label key={key} className="block">
          <span className="mb-1.5 block text-sm text-zinc-400">{t(label)}</span>
          <textarea
            value={prompts[key]}
            onChange={(e) => onChange({ ...prompts, [key]: e.target.value })}
            rows={3}
            placeholder={t("imagePrompts.placeholder")}
            className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
          />
        </label>
      ))}
    </section>
  );
}
