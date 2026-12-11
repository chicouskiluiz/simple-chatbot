import type { ChatOptions } from "../chat/chatOptions";

export interface RequestOptions {
  temperature: number;
  top_k: number;
  top_p: number;
  min_p: number;
  num_ctx: number;
  num_predict: number;
}

export function toRequestOptions(options: ChatOptions): RequestOptions {
  return {
    temperature: options.temperature,
    top_k: options.topK,
    top_p: options.topP,
    min_p: options.minP,
    num_ctx: options.numCtx,
    num_predict: options.numPredict,
  };
}

export interface OllamaModel {
  name: string;
  model: string;
  size: number;
  details?: {
    parameter_size?: string;
    quantization_level?: string;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatStreamChunk {
  model?: string;
  message?: { role: string; content?: string; thinking?: string };
  done?: boolean;
  done_reason?: string;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
  error?: string;
}

export interface ChatStats {
  model?: string;
  doneReason?: string;
  totalDuration?: number;
  loadDuration?: number;
  promptEvalCount?: number;
  promptEvalDuration?: number;
  evalCount?: number;
  evalDuration?: number;
  contextWindow?: number;
}

function toStats(chunk: ChatStreamChunk): ChatStats {
  return {
    model: chunk.model,
    doneReason: chunk.done_reason,
    totalDuration: chunk.total_duration,
    loadDuration: chunk.load_duration,
    promptEvalCount: chunk.prompt_eval_count,
    promptEvalDuration: chunk.prompt_eval_duration,
    evalCount: chunk.eval_count,
    evalDuration: chunk.eval_duration,
  };
}

export interface StreamDelta {
  content: string;
  thinking: string;
}

export type OllamaErrorCode = "unreachable" | "status" | "empty" | "server";

export class OllamaError extends Error {
  constructor(
    readonly code: OllamaErrorCode,
    readonly status?: number,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "OllamaError";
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
    throw new OllamaError("unreachable");
  }

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).trim();
    throw detail
      ? new OllamaError("server", res.status, detail)
      : new OllamaError("status", res.status);
  }
  return res;
}

export async function getVersion(baseUrl: string, signal?: AbortSignal): Promise<string> {
  const res = await request(joinUrl(baseUrl, "/api/version"), { signal });
  const data = (await res.json()) as { version: string };
  return data.version;
}

export async function listModels(baseUrl: string, signal?: AbortSignal): Promise<OllamaModel[]> {
  const res = await request(joinUrl(baseUrl, "/api/tags"), { signal });
  const data = (await res.json()) as { models?: OllamaModel[] };
  return data.models ?? [];
}

export async function unloadModel(baseUrl: string, model: string, signal?: AbortSignal) {
  await request(joinUrl(baseUrl, "/api/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, keep_alive: 0 }),
    signal,
  });
}

const contextWindows = new Map<string, number>();

export async function getContextWindow(
  baseUrl: string,
  model: string,
  signal?: AbortSignal,
): Promise<number | undefined> {
  const cacheKey = `${baseUrl}|${model}`;
  const cached = contextWindows.get(cacheKey);
  if (cached) return cached;

  const found =
    (await orUndefined(fromRunning(baseUrl, model, signal))) ??
    (await orUndefined(fromModelfile(baseUrl, model, signal)));

  if (found) contextWindows.set(cacheKey, found);
  return found;
}

async function orUndefined(promise: Promise<number | undefined>) {
  return promise.catch(() => undefined);
}

async function fromRunning(baseUrl: string, model: string, signal?: AbortSignal) {
  const res = await request(joinUrl(baseUrl, "/api/ps"), { signal });
  const data = (await res.json()) as { models?: Array<{ model?: string; context_length?: number }> };
  return data.models?.find((m) => m.model === model)?.context_length;
}

async function fromModelfile(baseUrl: string, model: string, signal?: AbortSignal) {
  const res = await request(joinUrl(baseUrl, "/api/show"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model }),
    signal,
  });
  const data = (await res.json()) as { parameters?: string };
  const match = data.parameters?.match(/^\s*num_ctx\s+(\d+)/m);
  return match ? Number(match[1]) : undefined;
}

class ThinkTagSplitter {
  private buffer = "";
  private inside = false;

  push(text: string): StreamDelta {
    this.buffer += text;
    let content = "";
    let thinking = "";

    for (;;) {
      const tag = this.inside ? "</think>" : "<think>";
      const at = this.buffer.indexOf(tag);

      if (at === -1) {
        const keep = partialTagLength(this.buffer, tag);
        const flushable = this.buffer.slice(0, this.buffer.length - keep);
        this.buffer = this.buffer.slice(this.buffer.length - keep);
        if (this.inside) thinking += flushable;
        else content += flushable;
        break;
      }

      const before = this.buffer.slice(0, at);
      if (this.inside) thinking += before;
      else content += before;
      this.buffer = this.buffer.slice(at + tag.length);
      this.inside = !this.inside;
    }

    return { content, thinking };
  }

  flush(): StreamDelta {
    const rest = this.buffer;
    this.buffer = "";
    return this.inside ? { content: "", thinking: rest } : { content: rest, thinking: "" };
  }
}

function partialTagLength(text: string, tag: string) {
  const max = Math.min(text.length, tag.length - 1);
  for (let len = max; len > 0; len--) {
    if (tag.startsWith(text.slice(text.length - len))) return len;
  }
  return 0;
}

export async function streamChat(
  baseUrl: string,
  model: string,
  messages: ChatMessage[],
  onDelta: (delta: StreamDelta) => void,
  options?: ChatOptions,
  signal?: AbortSignal,
): Promise<ChatStats | undefined> {
  const body: Record<string, unknown> = { model, messages, stream: true };
  if (options) {
    body.options = toRequestOptions(options);
    body.think = options.think;
  }

  const res = await request(joinUrl(baseUrl, "/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.body) throw new OllamaError("empty");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const splitter = new ThinkTagSplitter();
  let buffer = "";
  let stats: ChatStats | undefined;

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let chunk: ChatStreamChunk;
    try {
      chunk = JSON.parse(trimmed) as ChatStreamChunk;
    } catch {
      return;
    }

    if (chunk.error) throw new OllamaError("server", undefined, chunk.error);
    if (chunk.done) stats = toStats(chunk);

    const raw = chunk.message?.content ?? "";
    const delta = splitter.push(raw);
    const thinking = (chunk.message?.thinking ?? "") + delta.thinking;
    if (delta.content || thinking) onDelta({ content: delta.content, thinking });
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handleLine(line);
    }
    if (buffer) handleLine(buffer);

    const rest = splitter.flush();
    if (rest.content || rest.thinking) onDelta(rest);

    return stats;
  } finally {
    reader.cancel().catch(() => {});
  }
}
