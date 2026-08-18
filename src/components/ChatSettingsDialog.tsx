"use client";

import { useEffect, useState } from "react";
import {
  NUM_CTX_MAX,
  NUM_CTX_MIN,
  NUM_PREDICT_MIN,
  SLIDERS,
  THINK_LEVELS,
  clampNumCtx,
  clampNumPredict,
  normalizeOptions,
  withOptions,
  type ChatOptions,
  type SliderKey,
  type ThinkLevel,
} from "@/lib/chatOptions";
import { updateChat, type Chat } from "@/lib/db";
import { useT, type MessageKey } from "@/lib/i18n";
import type { OllamaModel } from "@/lib/ollama";

interface ChatSettingsDialogProps {
  chat: Chat;
  models: OllamaModel[];
  onClose: () => void;
}

const SLIDER_LABELS: Record<SliderKey, MessageKey> = {
  temperature: "chat.optTemperature",
  topK: "chat.optTopK",
  topP: "chat.optTopP",
  minP: "chat.optMinP",
};

const THINK_LABELS: Record<string, MessageKey> = {
  false: "chat.thinkFalse",
  true: "chat.thinkTrue",
  low: "chat.thinkLow",
  medium: "chat.thinkMedium",
  high: "chat.thinkHigh",
  max: "chat.thinkMax",
};

function toThinkLevel(value: string): ThinkLevel {
  if (value === "false") return false;
  if (value === "true") return true;
  return value as ThinkLevel;
}

export function ChatSettingsDialog({ chat, models, onClose }: ChatSettingsDialogProps) {
  const t = useT();
  const [model, setModel] = useState(chat.model);
  const [systemPrompt, setSystemPrompt] = useState(chat.systemPrompt);
  const [options, setOptions] = useState<ChatOptions>(() => withOptions(chat.options));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const modelOptions = models.some((m) => m.name === model)
    ? models.map((m) => m.name)
    : [model, ...models.map((m) => m.name)].filter(Boolean);

  const setNumCtx = (value: number) => {
    const numCtx = clampNumCtx(value);
    setOptions((prev) => ({ ...prev, numCtx, numPredict: clampNumPredict(prev.numPredict, numCtx) }));
  };

  const handleSave = async () => {
    await updateChat(chat.id, { model, systemPrompt, options: normalizeOptions(options) });
    onClose();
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
        <h2 className="border-b border-zinc-800 px-5 py-4 text-lg font-semibold">
          {t("chat.settings")}
        </h2>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.modelLabel")}</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            >
              {modelOptions.length === 0 && <option value="">{t("chat.noModel")}</option>}
              {modelOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.systemPrompt")}</label>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={5}
              placeholder={t("chat.systemPromptPlaceholder")}
              className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            />
          </div>

          {(Object.keys(SLIDERS) as SliderKey[]).map((key) => (
            <div key={key}>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <label className="text-zinc-400">{t(SLIDER_LABELS[key])}</label>
                <span className="tabular-nums text-zinc-300">{options[key]}</span>
              </div>
              <input
                type="range"
                min={SLIDERS[key].min}
                max={SLIDERS[key].max}
                step={SLIDERS[key].step}
                value={options[key]}
                onChange={(e) => setOptions((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                className="w-full accent-zinc-300"
              />
            </div>
          ))}

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.optNumCtx")}</label>
            <input
              type="number"
              min={NUM_CTX_MIN}
              max={NUM_CTX_MAX}
              value={options.numCtx}
              onChange={(e) => setOptions((prev) => ({ ...prev, numCtx: Number(e.target.value) }))}
              onBlur={(e) => setNumCtx(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm tabular-nums outline-none focus:border-zinc-500"
            />
            <p className="mt-1 text-xs text-zinc-500">
              {t("chat.optNumCtxHint", { min: NUM_CTX_MIN, max: NUM_CTX_MAX })}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.optNumPredict")}</label>
            <input
              type="number"
              min={NUM_PREDICT_MIN}
              max={options.numCtx}
              value={options.numPredict}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, numPredict: Number(e.target.value) }))
              }
              onBlur={(e) =>
                setOptions((prev) => ({
                  ...prev,
                  numPredict: clampNumPredict(Number(e.target.value), prev.numCtx),
                }))
              }
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm tabular-nums outline-none focus:border-zinc-500"
            />
            <p className="mt-1 text-xs text-zinc-500">{t("chat.optNumPredictHint")}</p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.optThink")}</label>
            <select
              value={String(options.think)}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, think: toThinkLevel(e.target.value) }))
              }
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            >
              {THINK_LEVELS.map((level) => (
                <option key={String(level)} value={String(level)}>
                  {t(THINK_LABELS[String(level)])}
                </option>
              ))}
            </select>
          </div>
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
