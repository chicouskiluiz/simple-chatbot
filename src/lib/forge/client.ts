export const DEFAULT_IMAGE_PARAMS = {
  steps: 25,
  cfgScale: 7,
  width: 1024,
  height: 1024,
  complementaryPrompt: "",
  negativePrompt:
    "low quality, ugly, unfinished, out of focus, deformed, disfigure, blurry, smudged, restricted palette, flat colors, painting style, anime style",
};

export type ImageParams = typeof DEFAULT_IMAGE_PARAMS;

export const IMAGE_PARAM_LIMITS = {
  steps: { min: 1, max: 150 },
  cfgScale: { min: 0, max: 30 },
  size: { min: 64, max: 2048, multiple: 8 },
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number | undefined, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function normalizeImageParams(input: Partial<ImageParams>): ImageParams {
  const { steps, cfgScale, size } = IMAGE_PARAM_LIMITS;
  const snapSize = (value: number | undefined, fallback: number) =>
    clamp(
      Math.round(finiteOr(value, fallback) / size.multiple) * size.multiple,
      size.min,
      size.max,
    );

  return {
    steps: clamp(Math.round(finiteOr(input.steps, DEFAULT_IMAGE_PARAMS.steps)), steps.min, steps.max),
    cfgScale: clamp(
      Math.round(finiteOr(input.cfgScale, DEFAULT_IMAGE_PARAMS.cfgScale) * 10) / 10,
      cfgScale.min,
      cfgScale.max,
    ),
    width: snapSize(input.width, DEFAULT_IMAGE_PARAMS.width),
    height: snapSize(input.height, DEFAULT_IMAGE_PARAMS.height),
    complementaryPrompt:
      typeof input.complementaryPrompt === "string"
        ? input.complementaryPrompt
        : DEFAULT_IMAGE_PARAMS.complementaryPrompt,
    negativePrompt:
      typeof input.negativePrompt === "string"
        ? input.negativePrompt
        : DEFAULT_IMAGE_PARAMS.negativePrompt,
  };
}

export function withComplement(prompt: string, complement: string): string {
  const base = prompt.trim();
  const extra = complement.trim();
  if (!extra) return base;
  if (!base) return extra;
  return /[.,;:!?]$/.test(base) ? `${base} ${extra}` : `${base}, ${extra}`;
}

export type ForgeErrorCode = "unreachable" | "status" | "empty" | "server";

export class ForgeError extends Error {
  constructor(
    readonly code: ForgeErrorCode,
    readonly status?: number,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "ForgeError";
  }
}

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ForgeError("unreachable");
  }
  if (!res.ok) throw new ForgeError("status", res.status);
  return res;
}

function base64ToBlob(base64: string, type: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function listCheckpoints(baseUrl: string, signal?: AbortSignal): Promise<string[]> {
  const res = await request(joinUrl(baseUrl, "/sdapi/v1/sd-models"), { signal });
  const data = (await res.json()) as { title: string }[];
  return data.map((m) => m.title);
}

export async function unloadCheckpoint(baseUrl: string, signal?: AbortSignal) {
  await request(joinUrl(baseUrl, "/sdapi/v1/unload-checkpoint"), { method: "POST", signal });
}

export async function generateImage(
  baseUrl: string,
  prompt: string,
  signal?: AbortSignal,
  params: ImageParams = DEFAULT_IMAGE_PARAMS,
): Promise<Blob> {
  const res = await request(joinUrl(baseUrl, "/sdapi/v1/txt2img"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: withComplement(prompt, params.complementaryPrompt),
      negative_prompt: params.negativePrompt,
      steps: params.steps,
      cfg_scale: params.cfgScale,
      width: params.width,
      height: params.height,
      batch_size: 1,
    }),
    signal,
  });

  const data = (await res.json()) as { images?: string[] };
  const first = data.images?.[0];
  if (!first) throw new ForgeError("empty");
  return base64ToBlob(first, "image/png");
}
