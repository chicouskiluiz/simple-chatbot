import { describe, expect, it } from "vitest";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import type { Profile } from "@/lib/db/database";
import {
  PROFILE_FILE_KIND,
  parseProfileFile,
  profileFileName,
  toProfileFile,
} from "@/lib/profiles/profileFile";

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "p1",
    name: "Revisor de código",
    systemPrompt: "Aponte bugs antes de estilo.",
    model: "qwen3:8b",
    options: { ...DEFAULT_CHAT_OPTIONS, temperature: 0.3, numCtx: 8192 },
    imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" },
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  };
}

function fileFor(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({ ...toProfileFile(profile()), ...overrides });
}

describe("toProfileFile", () => {
  it("carries the profile without its database identity", () => {
    const file = toProfileFile(profile());

    expect(file).toEqual({
      kind: PROFILE_FILE_KIND,
      version: 1,
      name: "Revisor de código",
      model: "qwen3:8b",
      systemPrompt: "Aponte bugs antes de estilo.",
      options: { ...DEFAULT_CHAT_OPTIONS, temperature: 0.3, numCtx: 8192 },
      imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" },
    });
    expect(file).not.toHaveProperty("id");
    expect(file).not.toHaveProperty("createdAt");
  });

  it("fills in the defaults for a profile saved without options", () => {
    expect(toProfileFile(profile({ options: undefined })).options).toEqual(DEFAULT_CHAT_OPTIONS);
  });
});

describe("round trip", () => {
  it("survives export followed by import", () => {
    const parsed = parseProfileFile(JSON.stringify(toProfileFile(profile())));

    expect(parsed).toEqual({
      ok: true,
      profile: {
        name: "Revisor de código",
        model: "qwen3:8b",
        systemPrompt: "Aponte bugs antes de estilo.",
        options: { ...DEFAULT_CHAT_OPTIONS, temperature: 0.3, numCtx: 8192 },
        imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" },
      },
    });
  });
});

describe("parseProfileFile rejects", () => {
  it("something that is not JSON", () => {
    expect(parseProfileFile("não sou json")).toEqual({ ok: false, reason: "notJson" });
    expect(parseProfileFile("")).toEqual({ ok: false, reason: "notJson" });
  });

  it("JSON that is not a profile file", () => {
    expect(parseProfileFile('{"hello":"world"}')).toEqual({ ok: false, reason: "notProfile" });
    expect(parseProfileFile("[1,2,3]")).toEqual({ ok: false, reason: "notProfile" });
    expect(parseProfileFile("null")).toEqual({ ok: false, reason: "notProfile" });
    expect(parseProfileFile('"texto"')).toEqual({ ok: false, reason: "notProfile" });
  });

  it("a chat export or any other kind", () => {
    expect(parseProfileFile('{"kind":"simple-chatbot.chat","version":1}')).toEqual({
      ok: false,
      reason: "notProfile",
    });
  });

  it("a format version it does not know", () => {
    expect(parseProfileFile(fileFor({ version: 2 }))).toEqual({
      ok: false,
      reason: "unsupportedVersion",
    });
  });

  it("a missing or blank name", () => {
    expect(parseProfileFile(fileFor({ name: undefined }))).toEqual({
      ok: false,
      reason: "badField",
    });
    expect(parseProfileFile(fileFor({ name: "   " }))).toEqual({ ok: false, reason: "badField" });
    expect(parseProfileFile(fileFor({ name: 42 }))).toEqual({ ok: false, reason: "badField" });
  });

  it("text fields that are not text", () => {
    expect(parseProfileFile(fileFor({ model: 7 }))).toEqual({ ok: false, reason: "badField" });
    expect(parseProfileFile(fileFor({ systemPrompt: { a: 1 } }))).toEqual({
      ok: false,
      reason: "badField",
    });
  });

  it("image prompts that are not text", () => {
    for (const imagePrompts of ["aquarela", null, { complementaryPrompt: 7 }, { negativePrompt: null }]) {
      expect(parseProfileFile(fileFor({ imagePrompts }))).toEqual({ ok: false, reason: "badField" });
    }
  });

  it("options that are not an object", () => {
    expect(parseProfileFile(fileFor({ options: "quente" }))).toEqual({
      ok: false,
      reason: "badField",
    });
  });

  it("a numeric option holding something that is not a number", () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, temperature: "quente" };

    expect(parseProfileFile(fileFor({ options }))).toEqual({ ok: false, reason: "badField" });
  });

  it("NaN, which JSON smuggles in as null", () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, numCtx: null };

    expect(parseProfileFile(fileFor({ options }))).toEqual({ ok: false, reason: "badField" });
  });

  it("a think level that does not exist", () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, think: "turbo" };

    expect(parseProfileFile(fileFor({ options }))).toEqual({ ok: false, reason: "badField" });
  });
});

describe("parseProfileFile repairs", () => {
  it("clamps numbers that are out of range instead of losing the profile", () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, temperature: 9, numCtx: 10, numPredict: 999999 };
    const parsed = parseProfileFile(fileFor({ options }));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.profile.options.temperature).toBe(1);
    expect(parsed.profile.options.numCtx).toBe(1024);
    expect(parsed.profile.options.numPredict).toBe(1024);
  });

  it("fills in options the file left out", () => {
    const parsed = parseProfileFile(fileFor({ options: { temperature: 0.2 } }));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.profile.options).toEqual({ ...DEFAULT_CHAT_OPTIONS, temperature: 0.2 });
  });

  it("accepts a file with no options at all", () => {
    const parsed = parseProfileFile(fileFor({ options: undefined }));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.profile.options).toEqual(DEFAULT_CHAT_OPTIONS);
  });

  it("accepts a file written before the image prompts, or with only one of them", () => {
    expect(parseProfileFile(fileFor({ imagePrompts: undefined }))).toMatchObject({
      ok: true,
      profile: { imagePrompts: { complementaryPrompt: "", negativePrompt: "" } },
    });
    expect(parseProfileFile(fileFor({ imagePrompts: { negativePrompt: "foto" } }))).toMatchObject({
      ok: true,
      profile: { imagePrompts: { complementaryPrompt: "", negativePrompt: "foto" } },
    });
  });

  it("ignores keys it does not know", () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, repeat_penalty: 1.2 };
    const parsed = parseProfileFile(fileFor({ options }));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.profile.options).toEqual(DEFAULT_CHAT_OPTIONS);
  });

  it("trims the name and accepts an empty model or prompt", () => {
    const parsed = parseProfileFile(
      fileFor({ name: "  Tradutor  ", model: undefined, systemPrompt: undefined }),
    );

    expect(parsed).toMatchObject({
      ok: true,
      profile: { name: "Tradutor", model: "", systemPrompt: "" },
    });
  });
});

describe("profileFileName", () => {
  it("slugs the profile name", () => {
    expect(profileFileName("Revisor de código")).toBe("revisor-de-codigo.profile.json");
    expect(profileFileName("Tradutor PT-EN")).toBe("tradutor-pt-en.profile.json");
  });

  it("falls back when the name has nothing usable", () => {
    expect(profileFileName("")).toBe("profile.profile.json");
    expect(profileFileName("♥♥♥")).toBe("profile.profile.json");
  });
});
