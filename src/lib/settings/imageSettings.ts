import { normalizeCustomWorkflow, type CustomWorkflow } from "../comfyui/customWorkflow";
import { CHROMA_DEFAULT_NEGATIVE } from "../comfyui/workflow";
import {
  DEFAULT_IMAGE_PARAMS,
  normalizeImageParams,
  type ImageParams,
} from "../forge/client";

export type ImageBackendId = "forge" | "comfyui";

export const IMAGE_BACKENDS: readonly ImageBackendId[] = ["forge", "comfyui"];

export const IMAGE_BATCH_LIMITS = { min: 1, max: 8 };

export interface ForgeSettings {
  url: string;
  unloadAfterImage: boolean;
  params: ImageParams;
}

export interface ComfySettings {
  url: string;
  unloadAfterImage: boolean;
  width: number;
  height: number;
  negativePrompt: string;
  workflow: CustomWorkflow | null;
}

export interface ImageSettings {
  backend: ImageBackendId;
  complementaryPrompt: string;
  batchSize: number;
  unloadOllamaBeforeImage: boolean;
  asyncGeneration: boolean;
  forge: ForgeSettings;
  comfyui: ComfySettings;
}

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  backend: "forge",
  complementaryPrompt: "",
  batchSize: 1,
  unloadOllamaBeforeImage: true,
  asyncGeneration: false,
  forge: {
    url: "http://127.0.0.1:7860",
    unloadAfterImage: false,
    params: DEFAULT_IMAGE_PARAMS,
  },
  comfyui: {
    url: "http://127.0.0.1:8188",
    unloadAfterImage: false,
    width: 1024,
    height: 1024,
    negativePrompt: CHROMA_DEFAULT_NEGATIVE,
    workflow: null,
  },
};

export interface StoredImageSettings {
  backend?: unknown;
  complementaryPrompt?: unknown;
  batchSize?: unknown;
  unloadOllamaBeforeImage?: unknown;
  asyncGeneration?: unknown;
  forge?: Partial<Omit<ForgeSettings, "params">> & { params?: Partial<ImageParams> };
  comfyui?: Partial<Omit<ComfySettings, "workflow">> & { workflow?: unknown };
}

export interface LegacyImageSettings {
  forgeUrl?: unknown;
  unloadForgeAfterImage?: unknown;
  imageParams?: Partial<ImageParams> & { complementaryPrompt?: unknown };
}

export function clampBatchSize(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_IMAGE_SETTINGS.batchSize;
  const { min, max } = IMAGE_BATCH_LIMITS;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

export function normalizeImageSettings(
  stored: StoredImageSettings = {},
  legacy: LegacyImageSettings = {},
): ImageSettings {
  const defaults = DEFAULT_IMAGE_SETTINGS;
  const backend = IMAGE_BACKENDS.find((id) => id === stored.backend) ?? defaults.backend;
  const size = normalizeImageParams({
    width: stored.comfyui?.width ?? defaults.comfyui.width,
    height: stored.comfyui?.height ?? defaults.comfyui.height,
  });

  return {
    backend,
    complementaryPrompt: text(
      stored.complementaryPrompt,
      text(legacy.imageParams?.complementaryPrompt, defaults.complementaryPrompt),
    ),
    batchSize: clampBatchSize(stored.batchSize),
    unloadOllamaBeforeImage:
      typeof stored.unloadOllamaBeforeImage === "boolean"
        ? stored.unloadOllamaBeforeImage
        : defaults.unloadOllamaBeforeImage,
    asyncGeneration: stored.asyncGeneration === true,
    forge: {
      url: text(stored.forge?.url, text(legacy.forgeUrl, defaults.forge.url)),
      unloadAfterImage:
        typeof stored.forge?.unloadAfterImage === "boolean"
          ? stored.forge.unloadAfterImage
          : legacy.unloadForgeAfterImage === true,
      params: normalizeImageParams({
        ...defaults.forge.params,
        ...legacy.imageParams,
        ...stored.forge?.params,
      }),
    },
    comfyui: {
      url: text(stored.comfyui?.url, defaults.comfyui.url),
      unloadAfterImage: stored.comfyui?.unloadAfterImage === true,
      width: size.width,
      height: size.height,
      negativePrompt: text(stored.comfyui?.negativePrompt, defaults.comfyui.negativePrompt),
      workflow: normalizeCustomWorkflow(stored.comfyui?.workflow),
    },
  };
}
