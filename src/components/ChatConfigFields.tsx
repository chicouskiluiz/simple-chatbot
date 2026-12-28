"use client";

import {
  NUM_CTX_MAX,
  NUM_CTX_MIN,
  NUM_PREDICT_MIN,
  SLIDERS,
  THINK_LEVELS,
  clampNumCtx,
  clampNumPredict,
  type ChatOptions,
  type SliderKey,
  type ThinkLevel,
} from "@/lib/chat/chatOptions";
import { useT, type MessageKey } from "@/lib/i18n/translate";
import type { ModelConfig } from "@/lib/profiles/profileConfig";
import type { OllamaModel } from "@/lib/ollama/client";

interface ChatConfigFieldsProps<T extends ModelConfig> {
  config: T;
  models: OllamaModel[];
  scope: "chat" | "profile" | "scene";
  onChange: (config: T) => void;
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

const FIELD_CLASS =
  "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500";

function toThinkLevel(value: string): ThinkLevel {
  if (value === "false") return false;
  if (value === "true") return true;
  return value as ThinkLevel;
}

export function ChatConfigFields<T extends ModelConfig>({
  config,
  models,
  scope,
  onChange,
}: ChatConfigFieldsProps<T>) {
  const t = useT();
  const { model, systemPrompt, options } = config;
  const forProfile = scope === "profile";
  const forScene = scope === "scene";
  const modelLabel: MessageKey = forScene
    ? "scene.modelLabel"
    : forProfile
      ? "profile.modelLabel"
      : "chat.modelLabel";
  const promptPlaceholder = forScene
    ? t("prompt.scene")
    : t(forProfile ? "profile.systemPromptPlaceholder" : "chat.systemPromptPlaceholder");

  const setOptions = (changes: Partial<ChatOptions>) =>
    onChange({ ...config, options: { ...options, ...changes } });

  const modelOptions = models.some((m) => m.name === model)
    ? models.map((m) => m.name)
    : [model, ...models.map((m) => m.name)].filter(Boolean);

  const setNumCtx = (value: number) => {
    const numCtx = clampNumCtx(value);
    setOptions({ numCtx, numPredict: clampNumPredict(options.numPredict, numCtx) });
  };

  return (
    <>
      <div>
        <label className="mb-1.5 block text-sm text-zinc-400">{t(modelLabel)}</label>
        <select
          value={model}
          onChange={(e) => onChange({ ...config, model: e.target.value })}
          className={FIELD_CLASS}
        >
          {forScene && <option value="">{t("scene.modelFromChat")}</option>}
          {!forScene && modelOptions.length === 0 && (
            <option value="">{t("chat.noModel")}</option>
          )}
          {modelOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-sm text-zinc-400">
          {t(forScene ? "scene.promptLabel" : "chat.systemPrompt")}
        </label>
        <textarea
          value={systemPrompt}
          onChange={(e) => onChange({ ...config, systemPrompt: e.target.value })}
          rows={forScene ? 8 : 5}
          placeholder={promptPlaceholder}
          className={`${FIELD_CLASS} resize-y`}
        />
        {forScene && <p className="mt-1 text-xs text-zinc-500">{t("scene.promptHint")}</p>}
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
            onChange={(e) => setOptions({ [key]: Number(e.target.value) })}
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
          onChange={(e) => setOptions({ numCtx: Number(e.target.value) })}
          onBlur={(e) => setNumCtx(Number(e.target.value))}
          className={`${FIELD_CLASS} tabular-nums`}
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
          onChange={(e) => setOptions({ numPredict: Number(e.target.value) })}
          onBlur={(e) =>
            setOptions({ numPredict: clampNumPredict(Number(e.target.value), options.numCtx) })
          }
          className={`${FIELD_CLASS} tabular-nums`}
        />
        <p className="mt-1 text-xs text-zinc-500">{t("chat.optNumPredictHint")}</p>
      </div>

      <div>
        <label className="mb-1.5 block text-sm text-zinc-400">{t("chat.optThink")}</label>
        <select
          value={String(options.think)}
          onChange={(e) => setOptions({ think: toThinkLevel(e.target.value) })}
          className={FIELD_CLASS}
        >
          {THINK_LEVELS.map((level) => (
            <option key={String(level)} value={String(level)}>
              {t(THINK_LABELS[String(level)])}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
