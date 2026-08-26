import { normalizeOptions, withOptions, type ChatOptions } from "./chatOptions";
import type { Chat, Profile } from "./db";

export interface ChatConfig {
  model: string;
  systemPrompt: string;
  options: ChatOptions;
}

export function configFromChat(chat: Chat): ChatConfig {
  return {
    model: chat.model,
    systemPrompt: chat.systemPrompt,
    options: withOptions(chat.options),
  };
}

export function configFromProfile(profile: Profile): ChatConfig {
  return {
    model: profile.model,
    systemPrompt: profile.systemPrompt,
    options: withOptions(profile.options),
  };
}

export function normalizeConfig(config: ChatConfig): ChatConfig {
  return {
    model: config.model,
    systemPrompt: config.systemPrompt,
    options: normalizeOptions(config.options),
  };
}

export function normalizeProfileName(name: string, fallback: string): string {
  const trimmed = name.trim();
  return trimmed || fallback;
}

export function isModelAvailable(model: string, available: string[]): boolean {
  if (!model) return false;
  return available.includes(model);
}
