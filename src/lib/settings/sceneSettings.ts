import { DEFAULT_CHAT_OPTIONS, normalizeOptions, type ChatOptions } from "../chat/chatOptions";

export interface SceneSettings {
  model: string;
  systemPrompt: string;
  includeChatInstructions: boolean;
  reviewDescription: boolean;
  maxTranscriptChars: number;
  options: ChatOptions;
}

export const TRANSCRIPT_CHARS_LIMITS = { min: 500, max: 100000 };

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  model: "",
  systemPrompt: "",
  includeChatInstructions: true,
  reviewDescription: false,
  maxTranscriptChars: 12000,
  options: { ...DEFAULT_CHAT_OPTIONS, think: "high" },
};

export function clampTranscriptChars(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SCENE_SETTINGS.maxTranscriptChars;
  const { min, max } = TRANSCRIPT_CHARS_LIMITS;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function normalizeSceneSettings(stored?: Partial<SceneSettings>): SceneSettings {
  const merged = { ...DEFAULT_SCENE_SETTINGS, ...stored };
  return {
    model: typeof merged.model === "string" ? merged.model : DEFAULT_SCENE_SETTINGS.model,
    systemPrompt:
      typeof merged.systemPrompt === "string"
        ? merged.systemPrompt
        : DEFAULT_SCENE_SETTINGS.systemPrompt,
    includeChatInstructions:
      typeof merged.includeChatInstructions === "boolean"
        ? merged.includeChatInstructions
        : DEFAULT_SCENE_SETTINGS.includeChatInstructions,
    reviewDescription:
      typeof merged.reviewDescription === "boolean"
        ? merged.reviewDescription
        : DEFAULT_SCENE_SETTINGS.reviewDescription,
    maxTranscriptChars: clampTranscriptChars(merged.maxTranscriptChars),
    options: normalizeOptions({ ...DEFAULT_SCENE_SETTINGS.options, ...stored?.options }),
  };
}
