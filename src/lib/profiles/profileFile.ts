import {
  DEFAULT_CHAT_OPTIONS,
  SLIDERS,
  THINK_LEVELS,
  normalizeOptions,
  type ChatOptions,
  type SliderKey,
  type ThinkLevel,
} from "../chat/chatOptions";
import type { Profile } from "../db/database";
import { EMPTY_IMAGE_PROMPTS, type ImagePrompts } from "../image/prompt";

export const PROFILE_FILE_KIND = "simple-chatbot.profile";
export const PROFILE_FILE_VERSION = 1;

export interface ProfileFile {
  kind: typeof PROFILE_FILE_KIND;
  version: number;
  name: string;
  model: string;
  systemPrompt: string;
  options: ChatOptions;
  imagePrompts: ImagePrompts;
}

export interface ImportedProfile {
  name: string;
  model: string;
  systemPrompt: string;
  options: ChatOptions;
  imagePrompts: ImagePrompts;
}

export type ImportErrorCode = "notJson" | "notProfile" | "unsupportedVersion" | "badField";

export type ParsedProfileFile =
  | { ok: true; profile: ImportedProfile }
  | { ok: false; reason: ImportErrorCode };

export function toProfileFile(profile: Profile): ProfileFile {
  return {
    kind: PROFILE_FILE_KIND,
    version: PROFILE_FILE_VERSION,
    name: profile.name,
    model: profile.model,
    systemPrompt: profile.systemPrompt,
    options: normalizeOptions({ ...DEFAULT_CHAT_OPTIONS, ...profile.options }),
    imagePrompts: { ...EMPTY_IMAGE_PROMPTS, ...profile.imagePrompts },
  };
}

export function profileFileName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return `${slug || "profile"}.profile.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type NumericKey = SliderKey | "numCtx" | "numPredict";

const NUMERIC_KEYS: NumericKey[] = [
  ...(Object.keys(SLIDERS) as SliderKey[]),
  "numCtx",
  "numPredict",
];

// Out-of-range numbers are clamped by normalizeOptions, the same way the dialog clamps what the
// user types. A wrong *type* is not a range problem, so it fails the whole file instead.
function readOptions(value: unknown): ChatOptions | null {
  if (value === undefined) return DEFAULT_CHAT_OPTIONS;
  if (!isRecord(value)) return null;

  const numbers: Partial<Record<NumericKey, number>> = {};
  for (const key of NUMERIC_KEYS) {
    const raw = value[key];
    if (raw === undefined) continue;
    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
    numbers[key] = raw;
  }

  let think = DEFAULT_CHAT_OPTIONS.think;
  if (value.think !== undefined) {
    if (!THINK_LEVELS.includes(value.think as ThinkLevel)) return null;
    think = value.think as ThinkLevel;
  }

  return normalizeOptions({ ...DEFAULT_CHAT_OPTIONS, ...numbers, think });
}

function readImagePrompts(value: unknown): ImagePrompts | null {
  if (value === undefined) return EMPTY_IMAGE_PROMPTS;
  if (!isRecord(value)) return null;

  const { complementaryPrompt = "", negativePrompt = "" } = value;
  if (typeof complementaryPrompt !== "string" || typeof negativePrompt !== "string") return null;
  return { complementaryPrompt, negativePrompt };
}

export function parseProfileFile(text: string): ParsedProfileFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "notJson" };
  }

  if (!isRecord(data) || data.kind !== PROFILE_FILE_KIND) {
    return { ok: false, reason: "notProfile" };
  }

  if (data.version !== PROFILE_FILE_VERSION) {
    return { ok: false, reason: "unsupportedVersion" };
  }

  const { name, model, systemPrompt } = data;
  if (typeof name !== "string" || !name.trim()) return { ok: false, reason: "badField" };
  if (model !== undefined && typeof model !== "string") return { ok: false, reason: "badField" };
  if (systemPrompt !== undefined && typeof systemPrompt !== "string") {
    return { ok: false, reason: "badField" };
  }

  const options = readOptions(data.options);
  if (!options) return { ok: false, reason: "badField" };

  const imagePrompts = readImagePrompts(data.imagePrompts);
  if (!imagePrompts) return { ok: false, reason: "badField" };

  return {
    ok: true,
    profile: {
      name: name.trim(),
      model: model ?? "",
      systemPrompt: systemPrompt ?? "",
      options,
      imagePrompts,
    },
  };
}
