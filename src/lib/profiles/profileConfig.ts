import { normalizeOptions, withOptions, type ChatOptions } from "../chat/chatOptions";
import type { Chat, Profile } from "../db/database";
import { EMPTY_IMAGE_PROMPTS, type ImagePrompts } from "../image/prompt";

export interface ModelConfig {
  model: string;
  systemPrompt: string;
  options: ChatOptions;
}

export interface ChatConfig extends ModelConfig {
  imagePrompts: ImagePrompts;
}

export function configFromChat(chat: Chat): ChatConfig {
  return {
    model: chat.model,
    systemPrompt: chat.systemPrompt,
    options: withOptions(chat.options),
    imagePrompts: { ...EMPTY_IMAGE_PROMPTS, ...chat.imagePrompts },
  };
}

export function configFromProfile(profile: Profile): ChatConfig {
  return {
    model: profile.model,
    systemPrompt: profile.systemPrompt,
    options: withOptions(profile.options),
    imagePrompts: { ...EMPTY_IMAGE_PROMPTS, ...profile.imagePrompts },
  };
}

export function normalizeConfig(config: ChatConfig): ChatConfig {
  return {
    model: config.model,
    systemPrompt: config.systemPrompt,
    options: normalizeOptions(config.options),
    imagePrompts: config.imagePrompts,
  };
}

export function normalizeProfileName(name: string, fallback: string): string {
  const trimmed = name.trim();
  return trimmed || fallback;
}

// An empty list means the model list has not loaded — the server is unreachable or still
// answering. That is not the profile's fault, so it must not be reported as a missing model.
export function shouldWarnMissingModel(model: string, available: string[]): boolean {
  if (!model || available.length === 0) return false;
  return !available.includes(model);
}
