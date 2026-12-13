export const CHROMA_FILES = {
  unet: "Chroma1-HD-Q6_K.gguf",
  textEncoder: "t5xxl_fp8_e4m3fn.safetensors",
  vae: "ae.safetensors",
} as const;

export const CHROMA_SAMPLING = {
  steps: 30,
  cfg: 4,
  alpha: 0.4,
  beta: 0.4,
  sampler: "euler",
  flowShift: 1,
} as const;

export const CHROMA_DEFAULT_NEGATIVE =
  "low quality, ugly, unfinished, out of focus, deformed, disfigure, blurry, smudged, restricted palette, flat colors, painting style, anime style, cartoon style, draw style, extra limps";

export interface WorkflowInput {
  prompt: string;
  negativePrompt: string;
  seed: number;
  width: number;
  height: number;
  batchSize: number;
}

export type NodeLink = [nodeId: string, outputIndex: number];

export interface GraphNode {
  class_type: string;
  inputs: Record<string, unknown>;
  _meta: { title: string };
}

export type ComfyGraph = Record<string, GraphNode>;

function node(classType: string, title: string, inputs: Record<string, unknown>): GraphNode {
  return { class_type: classType, inputs, _meta: { title } };
}

export function buildWorkflow(input: WorkflowInput): ComfyGraph {
  return {
    "753": node("UnetLoaderGGUF", "Load diffusion model", { unet_name: CHROMA_FILES.unet }),
    "701": node("ModelSamplingAuraFlow", "Flow Shift", {
      model: ["753", 0],
      shift: CHROMA_SAMPLING.flowShift,
      sampling: "flow",
    }),
    "733": node("CLIPLoader", "Load text encoder", {
      clip_name: CHROMA_FILES.textEncoder,
      type: "chroma",
      device: "default",
    }),
    "741": node("T5TokenizerOptions", "T5 tokenizer options", {
      clip: ["733", 0],
      min_padding: 0,
      min_length: 0,
    }),
    "748": node("CLIPTextEncode", "Positive prompt", { text: input.prompt, clip: ["741", 0] }),
    "749": node("CLIPTextEncode", "Negative prompt", {
      text: input.negativePrompt,
      clip: ["741", 0],
    }),
    "694": node("CFGGuider", "CFG guider", {
      model: ["701", 0],
      positive: ["748", 0],
      negative: ["749", 0],
      cfg: CHROMA_SAMPLING.cfg,
    }),
    "700": node("KSamplerSelect", "Sampler", { sampler_name: CHROMA_SAMPLING.sampler }),
    "751": node("BetaSamplingScheduler", "Scheduler", {
      model: ["701", 0],
      steps: CHROMA_SAMPLING.steps,
      alpha: CHROMA_SAMPLING.alpha,
      beta: CHROMA_SAMPLING.beta,
    }),
    "718": node("RandomNoise", "SEED", { noise_seed: input.seed }),
    "737": node("EmptySD3LatentImage", "Latent size", {
      width: input.width,
      height: input.height,
      batch_size: input.batchSize,
    }),
    "747": node("SamplerCustomAdvanced", "Sampler", {
      noise: ["718", 0],
      guider: ["694", 0],
      sampler: ["700", 0],
      sigmas: ["751", 0],
      latent_image: ["737", 0],
    }),
    "710": node("VAELoader", "Load VAE", { vae_name: CHROMA_FILES.vae }),
    "298": node("VAEDecode", "Decode", { samples: ["747", 0], vae: ["710", 0] }),
    "740": node("PreviewImage", "Result", { images: ["298", 0] }),
  };
}

export function requiredNodeClasses(): string[] {
  const graph = buildWorkflow({
    prompt: "",
    negativePrompt: "",
    seed: 0,
    width: 64,
    height: 64,
    batchSize: 1,
  });
  return [...new Set(Object.values(graph).map((n) => n.class_type))];
}

export function randomSeed(): number {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2));
  return high * 2 ** 21 + (low >>> 11);
}
