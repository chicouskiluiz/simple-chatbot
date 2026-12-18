import { describe, expect, it } from "vitest";
import { CHROMA_DEFAULT_NEGATIVE } from "@/lib/comfyui/workflow";
import { DEFAULT_IMAGE_PARAMS } from "@/lib/forge/client";
import {
  DEFAULT_IMAGE_SETTINGS,
  IMAGE_BATCH_LIMITS,
  clampBatchSize,
  normalizeImageSettings,
} from "@/lib/settings/imageSettings";

describe("normalizeImageSettings", () => {
  it("returns the defaults when nothing was stored", () => {
    expect(normalizeImageSettings()).toEqual(DEFAULT_IMAGE_SETTINGS);
    expect(normalizeImageSettings({})).toEqual(DEFAULT_IMAGE_SETTINGS);
  });

  it("starts on Forge, so existing users keep what they had", () => {
    expect(DEFAULT_IMAGE_SETTINGS.backend).toBe("forge");
  });

  it("keeps comfyui and falls back to forge for anything else", () => {
    expect(normalizeImageSettings({ backend: "comfyui" }).backend).toBe("comfyui");
    expect(normalizeImageSettings({ backend: "midjourney" }).backend).toBe("forge");
    expect(normalizeImageSettings({ backend: 3 }).backend).toBe("forge");
  });

  it("gives the ComfyUI side its own defaults", () => {
    const { comfyui } = normalizeImageSettings();

    expect(comfyui.url).toBe("http://127.0.0.1:8188");
    expect(comfyui.width).toBe(1024);
    expect(comfyui.negativePrompt).toBe(CHROMA_DEFAULT_NEGATIVE);
  });

  it("snaps the ComfyUI size to a multiple of 8 and clamps it", () => {
    const { comfyui } = normalizeImageSettings({ comfyui: { width: 1021, height: 99999 } });

    expect(comfyui.width).toBe(1024);
    expect(comfyui.height).toBe(2048);
  });

  it("keeps an empty ComfyUI negative prompt, which is how to turn it off", () => {
    expect(normalizeImageSettings({ comfyui: { negativePrompt: "" } }).comfyui.negativePrompt).toBe("");
  });

  it("uses the built-in workflow until one is uploaded, and drops a stored one that is broken", () => {
    expect(normalizeImageSettings().comfyui.workflow).toBeNull();
    expect(normalizeImageSettings({ comfyui: { workflow: { graph: "nope" } } }).comfyui.workflow).toBeNull();

    const workflow = {
      name: "w.json",
      graph: { "1": { class_type: "CLIPTextEncode", inputs: { text: "x" } } },
      mapping: { prompt: { node: "1", input: "text" } },
      output: null,
    };
    expect(normalizeImageSettings({ comfyui: { workflow } }).comfyui.workflow).toEqual({
      ...workflow,
      graph: { "1": { class_type: "CLIPTextEncode", inputs: { text: "x" }, _meta: { title: "" } } },
    });
  });

  it("only turns the ComfyUI unload on for a real true", () => {
    expect(normalizeImageSettings({ comfyui: { unloadAfterImage: true } }).comfyui.unloadAfterImage).toBe(true);
    expect(
      normalizeImageSettings({ comfyui: { unloadAfterImage: "yes" as never } }).comfyui.unloadAfterImage,
    ).toBe(false);
  });

  it("unloads Ollama before an image by default, and keeps an explicit false", () => {
    expect(normalizeImageSettings().unloadOllamaBeforeImage).toBe(true);
    expect(normalizeImageSettings({ unloadOllamaBeforeImage: false }).unloadOllamaBeforeImage).toBe(false);
    expect(normalizeImageSettings({ unloadOllamaBeforeImage: "no" }).unloadOllamaBeforeImage).toBe(true);
  });

  it("keeps asynchronous generation off unless it is a real true", () => {
    expect(normalizeImageSettings().asyncGeneration).toBe(false);
    expect(normalizeImageSettings({ asyncGeneration: true }).asyncGeneration).toBe(true);
    expect(normalizeImageSettings({ asyncGeneration: "yes" }).asyncGeneration).toBe(false);
  });

  it("fills missing Forge params from the defaults", () => {
    const { forge } = normalizeImageSettings({ forge: { params: { steps: 4, cfgScale: 1 } } });

    expect(forge.params).toEqual({ ...DEFAULT_IMAGE_PARAMS, steps: 4, cfgScale: 1 });
  });

  it("takes the shared prompt complement only from a string", () => {
    expect(normalizeImageSettings({ complementaryPrompt: "photo" }).complementaryPrompt).toBe("photo");
    expect(normalizeImageSettings({ complementaryPrompt: 5 }).complementaryPrompt).toBe("");
  });
});

describe("clampBatchSize", () => {
  it("clamps to the limits and rounds", () => {
    expect(clampBatchSize(0)).toBe(IMAGE_BATCH_LIMITS.min);
    expect(clampBatchSize(99)).toBe(IMAGE_BATCH_LIMITS.max);
    expect(clampBatchSize(2.6)).toBe(3);
  });

  it("falls back to one image for anything that is not a number", () => {
    expect(clampBatchSize(NaN)).toBe(1);
    expect(clampBatchSize("3")).toBe(1);
    expect(clampBatchSize(undefined)).toBe(1);
  });
});

describe("migration from the settings saved before the image backends existed", () => {
  const legacy = {
    forgeUrl: "http://forge.lan:7860",
    unloadForgeAfterImage: true,
    imageParams: { steps: 4, cfgScale: 1, width: 768, height: 512, complementaryPrompt: "photo" },
  };

  it("moves the Forge address, the unload toggle and the parameters into the Forge block", () => {
    const { forge } = normalizeImageSettings({}, legacy);

    expect(forge.url).toBe("http://forge.lan:7860");
    expect(forge.unloadAfterImage).toBe(true);
    expect(forge.params).toMatchObject({ steps: 4, cfgScale: 1, width: 768, height: 512 });
  });

  it("moves the prompt complement out of the Forge parameters, so both backends share it", () => {
    const settings = normalizeImageSettings({}, legacy);

    expect(settings.complementaryPrompt).toBe("photo");
    expect("complementaryPrompt" in settings.forge.params).toBe(false);
  });

  it("lets the new keys win once both exist", () => {
    const settings = normalizeImageSettings(
      {
        complementaryPrompt: "new",
        forge: { url: "http://new:7860", unloadAfterImage: false, params: { steps: 9 } },
      },
      legacy,
    );

    expect(settings.complementaryPrompt).toBe("new");
    expect(settings.forge.url).toBe("http://new:7860");
    expect(settings.forge.unloadAfterImage).toBe(false);
    expect(settings.forge.params.steps).toBe(9);
  });

  it("starts the new ComfyUI block from its defaults", () => {
    expect(normalizeImageSettings({}, legacy).comfyui).toEqual(DEFAULT_IMAGE_SETTINGS.comfyui);
  });
});
