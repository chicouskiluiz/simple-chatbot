import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComfyError, freeMemory, generateImages, inspect } from "@/lib/comfyui/client";
import { createCustomWorkflow, type CustomWorkflow } from "@/lib/comfyui/customWorkflow";
import { CHROMA_FILES, buildWorkflow, nodeClasses, type WorkflowInput } from "@/lib/comfyui/workflow";
import { FakeWebSocket } from "./fakeSocket";

const BASE = "http://comfy.test:8188/";

const INPUT: WorkflowInput = {
  prompt: "a house on a hill",
  negativePrompt: "blurry",
  seed: 7,
  width: 512,
  height: 512,
  batchSize: 2,
};

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>;

interface Call {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function history(id: string, overrides: Record<string, unknown> = {}) {
  return {
    [id]: {
      outputs: {
        "740": {
          images: [
            { filename: "a.png", subfolder: "", type: "temp" },
            { filename: "b.png", subfolder: "x", type: "temp" },
          ],
        },
      },
      status: { status_str: "success", completed: true, messages: [] },
      ...overrides,
    },
  };
}

function mockServer(handlers: Record<string, Handler>) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: unknown, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    calls.push({
      method,
      path: url.pathname + url.search,
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const handler = handlers[`${method} ${url.pathname}`];
    if (!handler) throw new Error(`unexpected request: ${method} ${url.pathname}`);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

function standardServer(extra: Record<string, Handler> = {}) {
  return mockServer({
    "POST /prompt": () => json({ prompt_id: "p1", node_errors: {} }),
    "GET /history/p1": () => json(history("p1")),
    "GET /view": () =>
      new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } }),
    "POST /interrupt": () => new Response(null, { status: 200 }),
    "POST /queue": () => new Response(null, { status: 200 }),
    ...extra,
  });
}

function finishWith(...events: unknown[]): Handler {
  return () => {
    for (const event of events) FakeWebSocket.last.push(event);
    return json({ prompt_id: "p1", node_errors: {} });
  };
}

const success = { type: "execution_success", data: { prompt_id: "p1" } };

beforeEach(() => {
  FakeWebSocket.reset();
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("generateImages", () => {
  it("returns every image of the batch and reports progress for its own prompt only", async () => {
    standardServer({
      "POST /prompt": finishWith(
        { type: "execution_start", data: { prompt_id: "p1" } },
        { type: "progress", data: { prompt_id: "someone-else", value: 9, max: 9 } },
        { type: "progress", data: { prompt_id: "p1", value: 3, max: 30 } },
        success,
      ),
    });
    const onProgress = vi.fn();

    const blobs = await generateImages(BASE, INPUT, { onProgress });

    expect(blobs).toHaveLength(2);
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith({ value: 3, max: 30 });
  });

  it("opens the socket with the same client id it queues the prompt with", async () => {
    const server = standardServer({ "POST /prompt": finishWith(success) });

    await generateImages(BASE, INPUT);

    const socket = FakeWebSocket.last;
    const queued = server.calls.find((c) => c.path === "/prompt");
    expect(socket.url).toMatch(/^ws:\/\/comfy\.test:8188\/ws\?clientId=/);
    expect(queued?.body?.client_id).toBe(socket.clientId);
    expect(socket.clientId).toBeTruthy();
  });

  it("sends the workflow built from the input", async () => {
    const server = standardServer({ "POST /prompt": finishWith(success) });

    await generateImages(BASE, INPUT);

    const graph = server.calls.find((c) => c.path === "/prompt")?.body?.prompt as Record<
      string,
      { inputs: Record<string, unknown> }
    >;
    expect(graph["748"].inputs.text).toBe("a house on a hill");
    expect(graph["737"].inputs.batch_size).toBe(2);
  });

  it("downloads each image from /view with its own filename, subfolder and type", async () => {
    const server = standardServer({ "POST /prompt": finishWith(success) });

    await generateImages(BASE, INPUT);

    expect(server.calls.filter((c) => c.path.startsWith("/view")).map((c) => c.path)).toEqual([
      "/view?filename=a.png&subfolder=&type=temp",
      "/view?filename=b.png&subfolder=x&type=temp",
    ]);
  });

  it("closes the socket when it is done", async () => {
    standardServer({ "POST /prompt": finishWith(success) });

    await generateImages(BASE, INPUT);

    expect(FakeWebSocket.last.closed).toBe(true);
  });

  it("ignores binary frames, which carry previews", async () => {
    standardServer({
      "POST /prompt": () => {
        FakeWebSocket.last.emit("message", { data: new Uint8Array([1, 2, 3]) });
        FakeWebSocket.last.push(success);
        return json({ prompt_id: "p1", node_errors: {} });
      },
    });

    expect(await generateImages(BASE, INPUT)).toHaveLength(2);
  });

  it("waits for events that arrive after the prompt was queued", async () => {
    standardServer();
    const promise = generateImages(BASE, INPUT);

    await vi.waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    FakeWebSocket.last.push(success);

    expect(await promise).toHaveLength(2);
  });

  it("treats the older 'executing with no node' event as the end of the run", async () => {
    standardServer({
      "POST /prompt": finishWith({ type: "executing", data: { prompt_id: "p1", node: null } }),
    });

    expect(await generateImages(BASE, INPUT)).toHaveLength(2);
  });

  it("fails with the server's message on an execution error", async () => {
    standardServer({
      "POST /prompt": finishWith({
        type: "execution_error",
        data: { prompt_id: "p1", exception_message: "CUDA out of memory" },
      }),
    });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({
      code: "failed",
      message: "CUDA out of memory",
    });
  });

  it("treats an interruption as an abort, not as a failure", async () => {
    standardServer({
      "POST /prompt": finishWith({ type: "execution_interrupted", data: { prompt_id: "p1" } }),
    });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("reads a failure that only shows up in the history", async () => {
    standardServer({
      "POST /prompt": finishWith(success),
      "GET /history/p1": () =>
        json(
          history("p1", {
            outputs: {},
            status: {
              status_str: "error",
              completed: false,
              messages: [["execution_error", { exception_message: "node exploded" }]],
            },
          }),
        ),
    });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({
      code: "failed",
      message: "node exploded",
    });
  });

  it("throws empty when the run produced no image", async () => {
    standardServer({
      "POST /prompt": finishWith(success),
      "GET /history/p1": () => json(history("p1", { outputs: { "740": {} } })),
    });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({ code: "empty" });
  });

  it("throws empty when the history has no entry for the prompt", async () => {
    standardServer({
      "POST /prompt": finishWith(success),
      "GET /history/p1": () => json({}),
    });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({ code: "empty" });
  });

  it("reports why the server rejected the workflow, node by node", async () => {
    standardServer({
      "POST /prompt": () =>
        json(
          {
            error: { type: "prompt_outputs_failed_validation", message: "Prompt outputs failed validation" },
            node_errors: {
              "753": {
                class_type: "UnetLoaderGGUF",
                errors: [{ message: "Value not in list", details: "unet_name: 'x' not in []" }],
              },
            },
          },
          400,
        ),
    });

    const error = await generateImages(BASE, INPUT).catch((e) => e);

    expect(error).toBeInstanceOf(ComfyError);
    expect(error).toMatchObject({ code: "rejected", status: 400 });
    expect(error.message).toContain("Prompt outputs failed validation");
    expect(error.message).toContain("UnetLoaderGGUF 753: Value not in list (unet_name: 'x' not in [])");
    expect(FakeWebSocket.last.closed).toBe(true);
  });

  it("throws status for any other failing answer", async () => {
    standardServer({ "POST /prompt": () => json({}, 500) });

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({ code: "status", status: 500 });
  });

  it("throws unreachable when fetch itself fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(generateImages(BASE, INPUT)).rejects.toMatchObject({ code: "unreachable" });
  });

  it("falls back to polling the history when the socket cannot be opened", async () => {
    FakeWebSocket.reset("fail");
    vi.useFakeTimers();
    let historyCalls = 0;
    standardServer({
      "GET /history/p1": () => (++historyCalls < 3 ? json({}) : json(history("p1"))),
    });

    const promise = generateImages(BASE, INPUT);
    await vi.advanceTimersByTimeAsync(2500);

    expect(await promise).toHaveLength(2);
    expect(historyCalls).toBeGreaterThanOrEqual(3);
  });

  it("falls back to polling when the socket never opens", async () => {
    FakeWebSocket.reset("hang");
    vi.useFakeTimers();
    standardServer();

    const promise = generateImages(BASE, INPUT);
    await vi.advanceTimersByTimeAsync(3500);

    expect(await promise).toHaveLength(2);
    expect(FakeWebSocket.last.closed).toBe(true);
  });

  it("falls back to polling when the socket drops mid-run", async () => {
    standardServer({
      "POST /prompt": () => {
        FakeWebSocket.last.close();
        return json({ prompt_id: "p1", node_errors: {} });
      },
    });

    expect(await generateImages(BASE, INPUT)).toHaveLength(2);
  });

  it("cancels the job on the server when it is aborted while waiting", async () => {
    const server = standardServer();
    const controller = new AbortController();

    const promise = generateImages(BASE, INPUT, { signal: controller.signal });
    const assertion = expect(promise).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(server.calls.some((c) => c.path === "/prompt")).toBe(true));
    controller.abort();
    await assertion;

    await vi.waitFor(() => {
      const interrupt = server.calls.find((c) => c.path === "/interrupt");
      const dequeue = server.calls.find((c) => c.path === "/queue");
      expect(interrupt?.body).toEqual({ prompt_id: "p1" });
      expect(dequeue?.body).toEqual({ delete: ["p1"] });
    });
    expect(FakeWebSocket.last.closed).toBe(true);
  });

  it("does not queue anything when it was already aborted", async () => {
    const server = standardServer();
    const controller = new AbortController();
    controller.abort();

    await expect(generateImages(BASE, INPUT, { signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(server.calls.some((c) => c.path === "/prompt")).toBe(false);
    expect(FakeWebSocket.last.closed).toBe(true);
  });
});

describe("freeMemory", () => {
  it("asks ComfyUI to unload its models and free memory", async () => {
    const server = mockServer({ "POST /free": () => new Response(null, { status: 200 }) });

    await freeMemory(BASE);

    expect(server.calls[0]).toMatchObject({
      method: "POST",
      path: "/free",
      body: { unload_models: true, free_memory: true },
    });
  });
});

const CUSTOM: CustomWorkflow = createCustomWorkflow("sdxl.json", {
  "3": {
    class_type: "KSampler",
    inputs: {
      seed: 1,
      steps: 20,
      cfg: 7,
      sampler_name: "euler",
      model: ["4", 0],
      positive: ["6", 0],
      negative: ["7", 0],
      latent_image: ["5", 0],
    },
    _meta: { title: "KSampler" },
  },
  "4": {
    class_type: "CheckpointLoaderSimple",
    inputs: { ckpt_name: "sdxl.safetensors" },
    _meta: { title: "" },
  },
  "5": {
    class_type: "EmptyLatentImage",
    inputs: { width: 1024, height: 1024, batch_size: 1 },
    _meta: { title: "" },
  },
  "6": { class_type: "CLIPTextEncode", inputs: { text: "old", clip: ["4", 1] }, _meta: { title: "" } },
  "7": { class_type: "CLIPTextEncode", inputs: { text: "bad", clip: ["4", 1] }, _meta: { title: "" } },
  "8": { class_type: "VAEDecode", inputs: { samples: ["3", 0], vae: ["4", 2] }, _meta: { title: "" } },
  "9": { class_type: "PreviewImage", inputs: { images: ["8", 0] }, _meta: { title: "" } },
  "10": {
    class_type: "SaveImage",
    inputs: { images: ["8", 0], filename_prefix: "x" },
    _meta: { title: "" },
  },
});

describe("generateImages with an uploaded workflow", () => {
  it("queues the uploaded graph with the values written where the mapping says", async () => {
    const server = standardServer({ "POST /prompt": finishWith(success) });

    await generateImages(BASE, INPUT, {}, { ...CUSTOM, output: null });

    const queued = server.calls.find((c) => c.path === "/prompt")?.body?.prompt as Record<
      string,
      { class_type: string; inputs: Record<string, unknown> }
    >;
    expect(queued["6"].inputs.text).toBe("a house on a hill");
    expect(queued["7"].inputs.text).toBe("blurry");
    expect(queued["3"].inputs).toMatchObject({ seed: 7, steps: 20, cfg: 7 });
    expect(queued["5"].inputs).toEqual({ width: 512, height: 512, batch_size: 2 });
    expect(queued["10"]).toMatchObject({ class_type: "PreviewImage", inputs: { images: ["8", 0] } });
  });

  it("returns only the images of the chosen output node", async () => {
    standardServer({
      "POST /prompt": finishWith(success),
      "GET /history/p1": () =>
        json(
          history("p1", {
            outputs: {
              "9": { images: [{ filename: "preview.png", subfolder: "", type: "temp" }] },
              "10": {
                images: [
                  { filename: "a.png", subfolder: "", type: "temp" },
                  { filename: "b.png", subfolder: "", type: "temp" },
                  { filename: "c.png", subfolder: "", type: "temp" },
                ],
              },
            },
          }),
        ),
    });

    expect(CUSTOM.output).toBe("10");
    expect(await generateImages(BASE, INPUT, {}, CUSTOM)).toHaveLength(3);
    expect(await generateImages(BASE, INPUT, {}, { ...CUSTOM, output: null })).toHaveLength(4);
  });
});

describe("inspect", () => {
  type Specs = Record<string, Record<string, unknown[]>>;

  function inspectServer(classes: string[], specs: Specs, missingNode?: string) {
    const handlers: Record<string, Handler> = {
      "GET /system_stats": () => json({ system: { comfyui_version: "0.3.99" } }),
    };
    for (const cls of classes) {
      handlers[`GET /object_info/${cls}`] = () =>
        cls === missingNode ? json({}) : json({ [cls]: { input: { required: specs[cls] ?? {} } } });
    }
    return mockServer(handlers);
  }

  const chromaClasses = nodeClasses(buildWorkflow(INPUT));

  function chromaSpecs(vaeFiles: string[] = [CHROMA_FILES.vae]): Specs {
    return {
      UnetLoaderGGUF: { unet_name: [[CHROMA_FILES.unet]] },
      CLIPLoader: { clip_name: [[CHROMA_FILES.textEncoder]], type: [["flux", "chroma"]] },
      VAELoader: { vae_name: [vaeFiles] },
      CLIPTextEncode: { text: ["STRING", { multiline: true }] },
    };
  }

  it("reports the version and nothing missing when the setup is complete", async () => {
    inspectServer(chromaClasses, chromaSpecs());

    expect(await inspect(BASE)).toEqual({ version: "0.3.99", missingNodes: [], missingOptions: [] });
  });

  it("names a custom node ComfyUI does not know", async () => {
    inspectServer(chromaClasses, chromaSpecs(), "UnetLoaderGGUF");

    const result = await inspect(BASE);

    expect(result.missingNodes).toEqual(["UnetLoaderGGUF"]);
    expect(result.missingOptions).toEqual([]);
  });

  it("names a model file ComfyUI does not list", async () => {
    inspectServer(chromaClasses, chromaSpecs(["taesd", "other.safetensors"]));

    expect((await inspect(BASE)).missingOptions).toEqual([
      { node: "710", input: "vae_name", value: CHROMA_FILES.vae },
    ]);
  });

  it("checks the uploaded workflow's own nodes, reading the newer COMBO spec too", async () => {
    const server = inspectServer(nodeClasses(CUSTOM.graph), {
      CheckpointLoaderSimple: { ckpt_name: ["COMBO", { options: ["other.safetensors"] }] },
      KSampler: { sampler_name: [["euler", "dpmpp_2m"]] },
    });

    const result = await inspect(BASE, CUSTOM);

    expect(server.calls.some((c) => c.path === "/object_info/UnetLoaderGGUF")).toBe(false);
    expect(result.missingOptions).toEqual([
      { node: "4", input: "ckpt_name", value: "sdxl.safetensors" },
    ]);
  });

  it("throws unreachable when ComfyUI cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(inspect(BASE)).rejects.toMatchObject({ code: "unreachable" });
  });
});
