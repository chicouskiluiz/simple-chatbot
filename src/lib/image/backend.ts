import { freeMemory, generateImages as comfyGenerate } from "../comfyui/client";
import type { GenerateOptions } from "../comfyui/client";
import { randomSeed } from "../comfyui/workflow";
import { generateImages as forgeGenerate, unloadCheckpoint } from "../forge/client";
import type { ImageSettings } from "../settings/imageSettings";
import { withComplement } from "./prompt";

export type { GenerateOptions, Progress } from "../comfyui/client";

export interface ImageBackend {
  readonly unloadAfterImage: boolean;
  generate(prompt: string, options?: GenerateOptions): Promise<Blob[]>;
  unload(): Promise<void>;
}

export function createImageBackend(image: ImageSettings): ImageBackend {
  if (image.backend === "comfyui") {
    const { url, unloadAfterImage, width, height, negativePrompt, workflow } = image.comfyui;
    return {
      unloadAfterImage,
      generate: (prompt, options) =>
        comfyGenerate(
          url,
          {
            prompt: withComplement(prompt, image.complementaryPrompt),
            negativePrompt,
            seed: randomSeed(),
            width,
            height,
            batchSize: image.batchSize,
          },
          options,
          workflow,
        ),
      unload: () => freeMemory(url),
    };
  }

  const { url, unloadAfterImage, params } = image.forge;
  return {
    unloadAfterImage,
    generate: (prompt, options) =>
      forgeGenerate(
        url,
        withComplement(prompt, image.complementaryPrompt),
        options?.signal,
        params,
        image.batchSize,
      ),
    unload: () => unloadCheckpoint(url),
  };
}
