import { describe, expect, it } from "vitest";
import { overrideImagePrompts, withComplement } from "@/lib/image/prompt";
import { DEFAULT_IMAGE_SETTINGS } from "@/lib/settings/imageSettings";

describe("overrideImagePrompts", () => {
  const global = { ...DEFAULT_IMAGE_SETTINGS, complementaryPrompt: "photorealistic" };

  it("keeps the global prompts when there are none, or only blank ones", () => {
    expect(overrideImagePrompts(global)).toEqual(global);
    expect(
      overrideImagePrompts(global, { complementaryPrompt: "  ", negativePrompt: "\n" }),
    ).toEqual(global);
  });

  it("replaces the global prompts, the negative in both generators", () => {
    const result = overrideImagePrompts(global, {
      complementaryPrompt: "watercolor",
      negativePrompt: "photo",
    });

    expect(result).toEqual({
      ...global,
      complementaryPrompt: "watercolor",
      forge: { ...global.forge, params: { ...global.forge.params, negativePrompt: "photo" } },
      comfyui: { ...global.comfyui, negativePrompt: "photo" },
    });
  });

  it("falls back field by field", () => {
    const result = overrideImagePrompts(global, { complementaryPrompt: "", negativePrompt: "photo" });

    expect(result.complementaryPrompt).toBe("photorealistic");
    expect(result.forge.params.negativePrompt).toBe("photo");
  });
});

describe("withComplement", () => {
  it("joins with a comma when the prompt does not end in punctuation", () => {
    expect(withComplement("um gato", "photorealistic")).toBe("um gato, photorealistic");
  });

  it("joins with a space when the prompt already ends in punctuation", () => {
    expect(withComplement("A cat sits.", "photorealistic")).toBe("A cat sits. photorealistic");
    expect(withComplement("a cat,", "photorealistic")).toBe("a cat, photorealistic");
  });

  it("returns the prompt untouched, only trimmed, when there is no complement", () => {
    expect(withComplement("  um gato  ", "")).toBe("um gato");
    expect(withComplement("um gato", "   \n ")).toBe("um gato");
  });

  it("returns the complement alone for an empty prompt", () => {
    expect(withComplement("", "photorealistic")).toBe("photorealistic");
  });
});

describe("withComplement applied twice", () => {
  it("does not repeat a complement the prompt already ends with", () => {
    const once = withComplement("A cat sits.", "photorealistic");
    expect(withComplement(once, "photorealistic")).toBe(once);
  });
});
