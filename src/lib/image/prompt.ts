import type { ImageSettings } from "../settings/imageSettings";

export interface ImagePrompts {
  complementaryPrompt: string;
  negativePrompt: string;
}

export const EMPTY_IMAGE_PROMPTS: ImagePrompts = {
  complementaryPrompt: "",
  negativePrompt: "",
};

export function overrideImagePrompts(image: ImageSettings, prompts?: ImagePrompts): ImageSettings {
  const { complementaryPrompt, negativePrompt } = { ...EMPTY_IMAGE_PROMPTS, ...prompts };
  const negative = negativePrompt.trim() ? { negativePrompt } : {};
  return {
    ...image,
    complementaryPrompt: complementaryPrompt.trim() ? complementaryPrompt : image.complementaryPrompt,
    forge: { ...image.forge, params: { ...image.forge.params, ...negative } },
    comfyui: { ...image.comfyui, ...negative },
  };
}

export function withComplement(prompt: string, complement: string): string {
  const base = prompt.trim();
  const extra = complement.trim();
  if (!extra || base.endsWith(extra)) return base;
  if (!base) return extra;
  return /[.,;:!?]$/.test(base) ? `${base} ${extra}` : `${base}, ${extra}`;
}
