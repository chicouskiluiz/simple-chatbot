import { describe, expect, it } from "vitest";
import { DEFAULT_SCENE_SETTINGS } from "@/lib/settings/sceneSettings";
import { DEFAULT_SETTINGS, normalizeSettings } from "@/lib/settings/appSettings";
import { DEFAULT_IMAGE_SETTINGS } from "@/lib/settings/imageSettings";

describe("normalizeSettings", () => {
  it("gives a user with settings saved before the scene feature the scene defaults", () => {
    const old = { baseUrl: "http://x:11434", defaultModel: "m" };

    const result = normalizeSettings(old);

    expect(result.baseUrl).toBe("http://x:11434");
    expect(result.scene).toEqual(DEFAULT_SCENE_SETTINGS);
    expect(result.image).toEqual(DEFAULT_IMAGE_SETTINGS);
  });

  it("moves the Forge keys saved at the top level into the image group", () => {
    const old = {
      baseUrl: "http://x:11434",
      forgeUrl: "http://forge.lan:7860",
      unloadForgeAfterImage: true,
      imageParams: { steps: 4, cfgScale: 1, complementaryPrompt: "photo" },
    };

    const { image } = normalizeSettings(old);

    expect(image.forge.url).toBe("http://forge.lan:7860");
    expect(image.forge.unloadAfterImage).toBe(true);
    expect(image.forge.params).toMatchObject({ steps: 4, cfgScale: 1 });
    expect(image.complementaryPrompt).toBe("photo");
    expect(image.backend).toBe("forge");
  });

  it("does not carry the old top-level keys into the result", () => {
    const result = normalizeSettings({
      forgeUrl: "http://forge.lan:7860",
      unloadForgeAfterImage: true,
      imageParams: { steps: 4 },
    });

    expect(Object.keys(result).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  });

  it("fills in a nested field a stored value lacks instead of dropping the whole group", () => {
    const stored = {
      image: { backend: "comfyui", batchSize: 4 },
      scene: { model: "other" },
    } as never;

    const result = normalizeSettings(stored);

    expect(result.image.backend).toBe("comfyui");
    expect(result.image.batchSize).toBe(4);
    expect(result.image.forge).toEqual(DEFAULT_IMAGE_SETTINGS.forge);
    expect(result.scene.model).toBe("other");
    expect(result.scene.options).toEqual(DEFAULT_SCENE_SETTINGS.options);
  });

  it("matches DEFAULT_SETTINGS when nothing was stored", () => {
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS);
  });
});
