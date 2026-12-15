import { describe, expect, it } from "vitest";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import {
  DEFAULT_SCENE_SETTINGS,
  TRANSCRIPT_CHARS_LIMITS,
  clampTranscriptChars,
  normalizeSceneSettings,
} from "@/lib/settings/sceneSettings";

describe("DEFAULT_SCENE_SETTINGS", () => {
  it("starts with high reasoning and the chat's own model and prompt", () => {
    expect(DEFAULT_SCENE_SETTINGS.options.think).toBe("high");
    expect(DEFAULT_SCENE_SETTINGS.model).toBe("");
    expect(DEFAULT_SCENE_SETTINGS.systemPrompt).toBe("");
  });
});

describe("normalizeSceneSettings", () => {
  it("returns the defaults when nothing was stored", () => {
    expect(normalizeSceneSettings()).toEqual(DEFAULT_SCENE_SETTINGS);
    expect(normalizeSceneSettings({})).toEqual(DEFAULT_SCENE_SETTINGS);
  });

  it("fills in options a stored value lacks, such as ones added by a later version", () => {
    const stored = { options: { temperature: 0.2 } } as never;

    const result = normalizeSceneSettings(stored);

    expect(result.options.temperature).toBe(0.2);
    expect(result.options.think).toBe("high");
    expect(result.options.numCtx).toBe(DEFAULT_CHAT_OPTIONS.numCtx);
  });

  it("clamps out-of-range options instead of rejecting them", () => {
    const result = normalizeSceneSettings({
      options: { ...DEFAULT_SCENE_SETTINGS.options, temperature: 9, numCtx: 10 },
    });

    expect(result.options.temperature).toBe(1);
    expect(result.options.numCtx).toBe(1024);
  });

  it("ignores values of the wrong type", () => {
    const result = normalizeSceneSettings({
      model: 5,
      systemPrompt: null,
      includeChatInstructions: "yes",
    } as never);

    expect(result.model).toBe("");
    expect(result.systemPrompt).toBe("");
    expect(result.includeChatInstructions).toBe(true);
  });

  it("keeps an explicit false for including the chat instructions", () => {
    expect(
      normalizeSceneSettings({ includeChatInstructions: false }).includeChatInstructions,
    ).toBe(false);
  });
});

describe("clampTranscriptChars", () => {
  it("clamps to the limits and rounds", () => {
    expect(clampTranscriptChars(1)).toBe(TRANSCRIPT_CHARS_LIMITS.min);
    expect(clampTranscriptChars(10 ** 9)).toBe(TRANSCRIPT_CHARS_LIMITS.max);
    expect(clampTranscriptChars(2000.6)).toBe(2001);
  });

  it("falls back to the default for NaN", () => {
    expect(clampTranscriptChars(NaN)).toBe(DEFAULT_SCENE_SETTINGS.maxTranscriptChars);
  });
});

describe("reviewDescription", () => {
  it("is off by default and ignores a value that is not a boolean", () => {
    expect(DEFAULT_SCENE_SETTINGS.reviewDescription).toBe(false);
    expect(normalizeSceneSettings({ reviewDescription: true }).reviewDescription).toBe(true);
    expect(normalizeSceneSettings({ reviewDescription: "yes" } as never).reviewDescription).toBe(false);
  });
});
