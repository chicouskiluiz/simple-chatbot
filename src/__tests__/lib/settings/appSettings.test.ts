import { describe, expect, it } from "vitest";
import { DEFAULT_IMAGE_PARAMS } from "@/lib/forge/client";
import { DEFAULT_SCENE_SETTINGS } from "@/lib/settings/sceneSettings";
import { DEFAULT_SETTINGS, normalizeSettings } from "@/lib/settings/appSettings";

describe("normalizeSettings", () => {
  it("gives a user with settings saved before the scene feature the scene defaults", () => {
    const old = { baseUrl: "http://x:11434", forgeUrl: "http://y:7860", defaultModel: "m" };

    const result = normalizeSettings(old);

    expect(result.baseUrl).toBe("http://x:11434");
    expect(result.scene).toEqual(DEFAULT_SCENE_SETTINGS);
    expect(result.imageParams).toEqual(DEFAULT_IMAGE_PARAMS);
  });

  it("fills in a nested field a stored value lacks instead of dropping the whole group", () => {
    const stored = {
      imageParams: { steps: 4, cfgScale: 1 },
      scene: { model: "other" },
    } as never;

    const result = normalizeSettings(stored);

    expect(result.imageParams).toEqual({ ...DEFAULT_IMAGE_PARAMS, steps: 4, cfgScale: 1 });
    expect(result.scene.model).toBe("other");
    expect(result.scene.options).toEqual(DEFAULT_SCENE_SETTINGS.options);
  });

  it("leaves the Forge unload off unless it was explicitly turned on", () => {
    expect(normalizeSettings({}).unloadForgeAfterImage).toBe(false);
    expect(normalizeSettings({ unloadForgeAfterImage: true }).unloadForgeAfterImage).toBe(true);
    expect(normalizeSettings({ unloadForgeAfterImage: "yes" } as never).unloadForgeAfterImage).toBe(
      false,
    );
  });

  it("matches DEFAULT_SETTINGS when nothing was stored", () => {
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS);
  });
});
