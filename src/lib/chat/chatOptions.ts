export type ThinkLevel = boolean | "low" | "medium" | "high" | "max";

export interface ChatOptions {
  temperature: number;
  topK: number;
  topP: number;
  minP: number;
  numCtx: number;
  numPredict: number;
  think: ThinkLevel;
}

export const DEFAULT_CHAT_OPTIONS: ChatOptions = {
  temperature: 0.7,
  topK: 40,
  topP: 0.9,
  minP: 0,
  numCtx: 16384,
  numPredict: -1,
  think: false,
};

export const SLIDERS = {
  temperature: { min: 0, max: 1, step: 0.1 },
  topK: { min: 0, max: 100, step: 10 },
  topP: { min: 0, max: 1, step: 0.1 },
  minP: { min: 0, max: 1, step: 0.1 },
} as const;

export type SliderKey = keyof typeof SLIDERS;

export const NUM_CTX_MIN = 1024;
export const NUM_CTX_MAX = 131072;
export const NUM_PREDICT_MIN = -1;

export const THINK_LEVELS: readonly ThinkLevel[] = [false, true, "low", "medium", "high", "max"];

export function withOptions(stored?: Partial<ChatOptions>): ChatOptions {
  return { ...DEFAULT_CHAT_OPTIONS, ...stored };
}

function clampStep(value: number, { min, max }: { min: number; max: number }, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function clampSlider(key: SliderKey, value: number): number {
  return clampStep(value, SLIDERS[key], DEFAULT_CHAT_OPTIONS[key]);
}

export function clampNumCtx(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CHAT_OPTIONS.numCtx;
  return Math.min(NUM_CTX_MAX, Math.max(NUM_CTX_MIN, Math.round(value)));
}

export function clampNumPredict(value: number, numCtx: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CHAT_OPTIONS.numPredict;
  return Math.min(clampNumCtx(numCtx), Math.max(NUM_PREDICT_MIN, Math.round(value)));
}

export function normalizeOptions(options: ChatOptions): ChatOptions {
  const numCtx = clampNumCtx(options.numCtx);
  return {
    temperature: clampSlider("temperature", options.temperature),
    topK: clampSlider("topK", options.topK),
    topP: clampSlider("topP", options.topP),
    minP: clampSlider("minP", options.minP),
    numCtx,
    numPredict: clampNumPredict(options.numPredict, numCtx),
    think: THINK_LEVELS.includes(options.think) ? options.think : DEFAULT_CHAT_OPTIONS.think,
  };
}
