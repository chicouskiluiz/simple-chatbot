import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createImageBackend } from "@/lib/image/backend";
import {
  DEFAULT_IMAGE_SETTINGS,
  type ImageSettings,
} from "@/lib/settings/imageSettings";
import { FakeWebSocket } from "../comfyui/fakeSocket";

const PNG_BASE64 = btoa(String.fromCharCode(137, 80, 78, 71));

interface Call {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

function stubFetch(handlers: Record<string, () => Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = init.method ?? "GET";
      calls.push({
        method,
        path: url.pathname,
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      });
      const handler = handlers[`${method} ${url.pathname}`];
      if (!handler) throw new Error(`unexpected request: ${method} ${url.pathname}`);
      return handler();
    }),
  );
  return calls;
}

const json = (body: unknown) => new Response(JSON.stringify(body));

function settings(overrides: Partial<ImageSettings>): ImageSettings {
  return { ...DEFAULT_IMAGE_SETTINGS, ...overrides };
}

beforeEach(() => {
  FakeWebSocket.reset();
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createImageBackend with Forge", () => {
  const forge = settings({
    backend: "forge",
    batchSize: 3,
    complementaryPrompt: "photorealistic",
  });

  it("sends the prompt followed by the shared complement, and the batch size", async () => {
    const calls = stubFetch({
      "POST /sdapi/v1/txt2img": () => json({ images: [PNG_BASE64, PNG_BASE64, PNG_BASE64] }),
    });

    const blobs = await createImageBackend(forge).generate("a cat");

    expect(blobs).toHaveLength(3);
    expect(calls[0].body).toMatchObject({ prompt: "a cat, photorealistic", batch_size: 3 });
  });

  it("uses the Forge address and unloads through unload-checkpoint", async () => {
    const calls = stubFetch({ "POST /sdapi/v1/unload-checkpoint": () => json({}) });

    await createImageBackend(forge).unload();

    expect(calls[0].path).toBe("/sdapi/v1/unload-checkpoint");
  });

  it("reflects the Forge unload toggle", () => {
    expect(createImageBackend(forge).unloadAfterImage).toBe(false);
    expect(
      createImageBackend({ ...forge, forge: { ...forge.forge, unloadAfterImage: true } }).unloadAfterImage,
    ).toBe(true);
  });
});

describe("createImageBackend with ComfyUI", () => {
  const comfy = settings({
    backend: "comfyui",
    batchSize: 2,
    complementaryPrompt: "photorealistic",
    comfyui: {
      ...DEFAULT_IMAGE_SETTINGS.comfyui,
      width: 640,
      height: 448,
      negativePrompt: "blurry",
      unloadAfterImage: true,
    },
  });

  function comfyServer() {
    return stubFetch({
      "POST /prompt": () => {
        FakeWebSocket.last.push({ type: "execution_success", data: { prompt_id: "p1" } });
        return json({ prompt_id: "p1", node_errors: {} });
      },
      "GET /history/p1": () =>
        json({
          p1: {
            outputs: { "740": { images: [{ filename: "a.png", subfolder: "", type: "temp" }] } },
            status: { status_str: "success", completed: true },
          },
        }),
      "GET /view": () => new Response(new Uint8Array([1])),
      "POST /free": () => new Response(null),
    });
  }

  it("builds the workflow from the shared and the ComfyUI settings", async () => {
    const calls = comfyServer();

    await createImageBackend(comfy).generate("a cat");

    const graph = calls.find((c) => c.path === "/prompt")?.body?.prompt as Record<
      string,
      { inputs: Record<string, unknown> }
    >;
    expect(graph["748"].inputs.text).toBe("a cat, photorealistic");
    expect(graph["749"].inputs.text).toBe("blurry");
    expect(graph["737"].inputs).toEqual({ width: 640, height: 448, batch_size: 2 });
  });

  it("draws a new seed for every generation", async () => {
    const calls = comfyServer();
    const backend = createImageBackend(comfy);

    await backend.generate("a cat");
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    await backend.generate("a cat");

    const seeds = calls
      .filter((c) => c.path === "/prompt")
      .map((c) => (c.body?.prompt as Record<string, { inputs: { noise_seed?: number } }>)["718"].inputs.noise_seed);
    expect(seeds).toHaveLength(2);
    expect(seeds[0]).not.toBe(seeds[1]);
    expect(Number.isSafeInteger(seeds[0])).toBe(true);
  });

  it("unloads through /free and reflects the ComfyUI unload toggle", async () => {
    const calls = comfyServer();
    const backend = createImageBackend(comfy);

    await backend.unload();

    expect(backend.unloadAfterImage).toBe(true);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/free" });
  });
});
