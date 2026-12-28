import { describe, expect, it } from "vitest";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import type { Chat, Profile } from "@/lib/db/database";
import {
  configFromChat,
  configFromProfile,
  normalizeConfig,
  normalizeProfileName,
  shouldWarnMissingModel,
} from "@/lib/profiles/profileConfig";

function chat(overrides: Partial<Chat> = {}): Chat {
  return {
    id: "c1",
    title: "",
    systemPrompt: "prompt do chat",
    model: "qwen3:8b",
    options: { ...DEFAULT_CHAT_OPTIONS, temperature: 0.3 },
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "p1",
    name: "Revisor",
    systemPrompt: "prompt do perfil",
    model: "llama3:8b",
    options: { ...DEFAULT_CHAT_OPTIONS, numCtx: 32768 },
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe("configFromChat", () => {
  it("takes the fields a profile can carry", () => {
    expect(configFromChat(chat())).toEqual({
      model: "qwen3:8b",
      systemPrompt: "prompt do chat",
      options: { ...DEFAULT_CHAT_OPTIONS, temperature: 0.3 },
      imagePrompts: { complementaryPrompt: "", negativePrompt: "" },
    });
  });

  it("carries the image prompts of the chat", () => {
    const { imagePrompts } = { imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" } };
    expect(configFromChat(chat({ imagePrompts })).imagePrompts).toEqual(imagePrompts);
  });

  it("falls back to the defaults for a chat older than the options", () => {
    expect(configFromChat(chat({ options: undefined })).options).toEqual(DEFAULT_CHAT_OPTIONS);
  });
});

describe("configFromProfile", () => {
  it("reads the profile the same shape a chat produces", () => {
    expect(configFromProfile(profile())).toEqual({
      model: "llama3:8b",
      systemPrompt: "prompt do perfil",
      options: { ...DEFAULT_CHAT_OPTIONS, numCtx: 32768 },
      imagePrompts: { complementaryPrompt: "", negativePrompt: "" },
    });
  });

  it("carries the image prompts of the profile", () => {
    const { imagePrompts } = { imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" } };
    expect(configFromProfile(profile({ imagePrompts })).imagePrompts).toEqual(imagePrompts);
  });

  it("fills in the defaults when the profile stored none", () => {
    expect(configFromProfile(profile({ options: undefined })).options).toEqual(
      DEFAULT_CHAT_OPTIONS,
    );
  });

  it("keeps an empty system prompt empty instead of inventing one", () => {
    expect(configFromProfile(profile({ systemPrompt: "" })).systemPrompt).toBe("");
  });
});

describe("normalizeConfig", () => {
  it("clamps the options and leaves model and prompt untouched", () => {
    const normalized = normalizeConfig({
      model: "qwen3:8b",
      systemPrompt: "  espaços preservados  ",
      options: { ...DEFAULT_CHAT_OPTIONS, temperature: 9, numCtx: 10, numPredict: 999999 },
      imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" },
    });

    expect(normalized.model).toBe("qwen3:8b");
    expect(normalized.systemPrompt).toBe("  espaços preservados  ");
    expect(normalized.imagePrompts).toEqual({ complementaryPrompt: "aquarela", negativePrompt: "foto" });
    expect(normalized.options.temperature).toBe(1);
    expect(normalized.options.numCtx).toBe(1024);
    expect(normalized.options.numPredict).toBe(1024);
  });
});

describe("normalizeProfileName", () => {
  it("trims the name", () => {
    expect(normalizeProfileName("  Revisor  ", "fallback")).toBe("Revisor");
  });

  it("falls back when the name is blank", () => {
    expect(normalizeProfileName("", "Perfil sem nome")).toBe("Perfil sem nome");
    expect(normalizeProfileName("   ", "Perfil sem nome")).toBe("Perfil sem nome");
  });
});

describe("shouldWarnMissingModel", () => {
  it("warns about a profile pointing at a model the server no longer has", () => {
    expect(shouldWarnMissingModel("llama3:8b", ["qwen3:8b"])).toBe(true);
  });

  it("stays quiet when the model is there", () => {
    expect(shouldWarnMissingModel("qwen3:8b", ["qwen3:8b", "llama3:8b"])).toBe(false);
  });

  it("stays quiet when the model list has not loaded", () => {
    expect(shouldWarnMissingModel("qwen3:8b", [])).toBe(false);
  });

  it("stays quiet for a profile with no model at all", () => {
    expect(shouldWarnMissingModel("", ["qwen3:8b"])).toBe(false);
  });
});
