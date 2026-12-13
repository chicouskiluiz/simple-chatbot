import { newId } from "../storage/uuid";
import {
  CHROMA_FILES,
  buildWorkflow,
  requiredNodeClasses,
  type ComfyGraph,
  type WorkflowInput,
} from "./workflow";

export type ComfyErrorCode = "unreachable" | "status" | "rejected" | "failed" | "empty";

export class ComfyError extends Error {
  constructor(
    readonly code: ComfyErrorCode,
    readonly status?: number,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "ComfyError";
  }
}

export interface Progress {
  value: number;
  max: number;
}

export interface GenerateOptions {
  signal?: AbortSignal;
  onProgress?: (progress: Progress) => void;
}

export interface Inspection {
  version: string;
  missingNodes: string[];
  missingFiles: { kind: "unet" | "textEncoder" | "vae"; name: string }[];
}

interface ComfyEvent {
  type: string;
  data?: {
    prompt_id?: string;
    node?: string | null;
    value?: number;
    max?: number;
    exception_message?: string;
  };
}

interface ImageRef {
  filename: string;
  subfolder: string;
  type: string;
}

interface HistoryEntry {
  outputs?: Record<string, { images?: ImageRef[] }>;
  status?: {
    status_str?: string;
    completed?: boolean;
    messages?: [string, { exception_message?: string }][];
  };
}

type NodeInfo = Record<string, { input?: { required?: Record<string, unknown[]> } }>;

const SOCKET_OPEN_TIMEOUT_MS = 3000;
const POLL_INTERVAL_MS = 1000;

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

function abortError() {
  return new DOMException("Aborted", "AbortError");
}

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new ComfyError("unreachable");
  }
  if (!res.ok) throw new ComfyError("status", res.status);
  return res;
}

function postJson(baseUrl: string, path: string, body: unknown, signal?: AbortSignal) {
  return request(joinUrl(baseUrl, path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

function rejectionMessage(body: {
  error?: { message?: string; details?: string };
  node_errors?: Record<string, { class_type?: string; errors?: { message?: string; details?: string }[] }>;
}): string {
  const lines: string[] = [];
  if (body.error?.message) lines.push(body.error.message);

  for (const [id, nodeError] of Object.entries(body.node_errors ?? {})) {
    for (const e of nodeError.errors ?? []) {
      const detail = e.details ? ` (${e.details})` : "";
      lines.push(`${nodeError.class_type ?? "node"} ${id}: ${e.message ?? "error"}${detail}`);
    }
  }

  return lines.join("; ") || "The workflow was rejected";
}

async function queuePrompt(
  baseUrl: string,
  graph: ComfyGraph,
  clientId: string,
  signal?: AbortSignal,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(joinUrl(baseUrl, "/prompt"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: graph, client_id: clientId }),
      signal,
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new ComfyError("unreachable");
  }

  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ComfyError("rejected", 400, rejectionMessage(body));
  }
  if (!res.ok) throw new ComfyError("status", res.status);

  const data = (await res.json()) as { prompt_id?: string };
  if (!data.prompt_id) throw new ComfyError("failed", undefined, "ComfyUI returned no prompt id");
  return data.prompt_id;
}

async function cancel(baseUrl: string, promptId: string) {
  await Promise.allSettled([
    postJson(baseUrl, "/interrupt", { prompt_id: promptId }),
    postJson(baseUrl, "/queue", { delete: [promptId] }),
  ]);
}

function openSocket(baseUrl: string, clientId: string): Promise<WebSocket | null> {
  return new Promise((resolve) => {
    let socket: WebSocket;
    try {
      const url = joinUrl(baseUrl, `/ws?clientId=${encodeURIComponent(clientId)}`);
      socket = new WebSocket(url.replace(/^http/, "ws"));
    } catch {
      resolve(null);
      return;
    }

    const timer = setTimeout(() => {
      socket.close();
      resolve(null);
    }, SOCKET_OPEN_TIMEOUT_MS);

    socket.addEventListener(
      "open",
      () => {
        clearTimeout(timer);
        resolve(socket);
      },
      { once: true },
    );
    socket.addEventListener(
      "error",
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { once: true },
    );
  });
}

interface Watcher {
  events: ComfyEvent[];
  listeners: Set<() => void>;
  closed: boolean;
}

function watch(socket: WebSocket): Watcher {
  const watcher: Watcher = { events: [], listeners: new Set(), closed: false };

  socket.addEventListener("message", (message) => {
    if (typeof message.data !== "string") return;
    try {
      watcher.events.push(JSON.parse(message.data) as ComfyEvent);
    } catch {
      return;
    }
    watcher.listeners.forEach((listener) => listener());
  });

  socket.addEventListener("close", () => {
    watcher.closed = true;
    watcher.listeners.forEach((listener) => listener());
  });

  return watcher;
}

function waitForEvents(
  watcher: Watcher,
  promptId: string,
  onProgress: GenerateOptions["onProgress"],
  signal?: AbortSignal,
): Promise<"done" | "lost"> {
  return new Promise((resolve, reject) => {
    let cursor = 0;

    const finish = (settle: () => void) => {
      watcher.listeners.delete(check);
      signal?.removeEventListener("abort", onAbort);
      settle();
    };

    const onAbort = () => finish(() => reject(abortError()));

    const check = () => {
      while (cursor < watcher.events.length) {
        const { type, data } = watcher.events[cursor++];
        if (data?.prompt_id !== promptId) continue;

        if (type === "progress" && typeof data.value === "number" && typeof data.max === "number") {
          onProgress?.({ value: data.value, max: data.max });
        } else if (type === "execution_success" || (type === "executing" && data.node === null)) {
          return finish(() => resolve("done"));
        } else if (type === "execution_error") {
          const message = data.exception_message ?? "ComfyUI reported an execution error";
          return finish(() => reject(new ComfyError("failed", undefined, message)));
        } else if (type === "execution_interrupted") {
          return finish(() => reject(abortError()));
        }
      }
      if (watcher.closed) finish(() => resolve("lost"));
    };

    watcher.listeners.add(check);
    signal?.addEventListener("abort", onAbort);
    if (signal?.aborted) onAbort();
    else check();
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function readHistory(baseUrl: string, promptId: string, signal?: AbortSignal) {
  const res = await request(joinUrl(baseUrl, `/history/${encodeURIComponent(promptId)}`), { signal });
  const body = (await res.json()) as Record<string, HistoryEntry>;
  return body[promptId];
}

async function pollUntilDone(baseUrl: string, promptId: string, signal?: AbortSignal) {
  for (;;) {
    const entry = await readHistory(baseUrl, promptId, signal);
    if (entry?.status?.completed || entry?.status?.status_str === "error" || entry?.outputs) return;
    await sleep(POLL_INTERVAL_MS, signal);
  }
}

function failureMessage(entry: HistoryEntry): string {
  const failure = entry.status?.messages?.find(([kind]) => kind === "execution_error");
  return failure?.[1]?.exception_message ?? "ComfyUI reported an execution error";
}

function imagesOf(entry: HistoryEntry): ImageRef[] {
  return Object.values(entry.outputs ?? {}).flatMap((output) => output.images ?? []);
}

async function fetchImage(baseUrl: string, ref: ImageRef, signal?: AbortSignal): Promise<Blob> {
  const query = new URLSearchParams({
    filename: ref.filename,
    subfolder: ref.subfolder,
    type: ref.type,
  });
  const res = await request(joinUrl(baseUrl, `/view?${query}`), { signal });
  return res.blob();
}

export async function generateImages(
  baseUrl: string,
  input: WorkflowInput,
  { signal, onProgress }: GenerateOptions = {},
): Promise<Blob[]> {
  const clientId = newId();
  const socket = await openSocket(baseUrl, clientId);
  const watcher = socket ? watch(socket) : null;
  let promptId: string | null = null;

  const onAbort = () => {
    if (promptId) void cancel(baseUrl, promptId);
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    if (signal?.aborted) throw abortError();

    promptId = await queuePrompt(baseUrl, buildWorkflow(input), clientId, signal);
    if (signal?.aborted) {
      onAbort();
      throw abortError();
    }

    const outcome = watcher
      ? await waitForEvents(watcher, promptId, onProgress, signal)
      : "lost";
    if (outcome === "lost") await pollUntilDone(baseUrl, promptId, signal);

    const entry = await readHistory(baseUrl, promptId, signal);
    if (!entry) throw new ComfyError("empty");
    if (entry.status?.status_str === "error") {
      throw new ComfyError("failed", undefined, failureMessage(entry));
    }

    const refs = imagesOf(entry);
    if (refs.length === 0) throw new ComfyError("empty");
    return await Promise.all(refs.map((ref) => fetchImage(baseUrl, ref, signal)));
  } finally {
    signal?.removeEventListener("abort", onAbort);
    socket?.close();
  }
}

export async function freeMemory(baseUrl: string, signal?: AbortSignal) {
  await postJson(baseUrl, "/free", { unload_models: true, free_memory: true }, signal);
}

async function nodeInfo(baseUrl: string, nodeClass: string, signal?: AbortSignal) {
  const res = await request(joinUrl(baseUrl, `/object_info/${encodeURIComponent(nodeClass)}`), {
    signal,
  });
  return (await res.json()) as NodeInfo;
}

function optionsOf(info: NodeInfo, nodeClass: string, input: string): string[] {
  const options = info[nodeClass]?.input?.required?.[input]?.[0];
  return Array.isArray(options) ? (options as string[]) : [];
}

export async function inspect(baseUrl: string, signal?: AbortSignal): Promise<Inspection> {
  const stats = await request(joinUrl(baseUrl, "/system_stats"), { signal });
  const version =
    ((await stats.json()) as { system?: { comfyui_version?: string } }).system?.comfyui_version ??
    "?";

  const classes = requiredNodeClasses();
  const infos = await Promise.all(classes.map((c) => nodeInfo(baseUrl, c, signal)));
  const missingNodes = classes.filter((c, i) => !infos[i][c]);

  const byClass = Object.fromEntries(classes.map((c, i) => [c, infos[i]]));
  const files: Inspection["missingFiles"] = [];
  const checks = [
    { kind: "unet", cls: "UnetLoaderGGUF", input: "unet_name", name: CHROMA_FILES.unet },
    { kind: "textEncoder", cls: "CLIPLoader", input: "clip_name", name: CHROMA_FILES.textEncoder },
    { kind: "vae", cls: "VAELoader", input: "vae_name", name: CHROMA_FILES.vae },
  ] as const;

  for (const { kind, cls, input, name } of checks) {
    if (missingNodes.includes(cls)) continue;
    if (!optionsOf(byClass[cls], cls, input).includes(name)) files.push({ kind, name });
  }

  return { version, missingNodes, missingFiles: files };
}
