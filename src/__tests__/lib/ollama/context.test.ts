import { afterEach, describe, expect, it, vi } from "vitest";
import { getContextWindow } from "@/lib/ollama/client";

const MODEL = "qwen3.5:latest";

let baseUrlSeq = 0;

function freshBaseUrl() {
  baseUrlSeq += 1;
  return `http://ollama-${baseUrlSeq}.test:11434`;
}

interface Routes {
  ps?: () => Response | Promise<Response>;
  show?: () => Response | Promise<Response>;
}

function route(routes: Routes) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("/api/ps")) {
      if (!routes.ps) throw new TypeError("Failed to fetch");
      return routes.ps();
    }
    if (url.endsWith("/api/show")) {
      if (!routes.show) throw new TypeError("Failed to fetch");
      return routes.show();
    }
    throw new Error(`unexpected url ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function loaded(models: Array<{ model: string; context_length?: number }>) {
  return () => json({ models });
}

function modelfile(parameters: string) {
  return () => json({ parameters });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getContextWindow", () => {
  it("uses the context of the loaded instance from /api/ps", async () => {
    route({
      ps: loaded([{ model: MODEL, context_length: 16384 }]),
      show: modelfile("num_ctx 262144"),
    });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(16384);
  });

  it("falls back to num_ctx when the model is not loaded", async () => {
    route({
      ps: loaded([{ model: "other:latest", context_length: 4096 }]),
      show: modelfile("temperature 0.9\nnum_ctx                        16384\n"),
    });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(16384);
  });

  it("falls back when /api/ps is missing, as on older Ollama", async () => {
    route({
      ps: () => json({ error: "not found" }, 404),
      show: modelfile("num_ctx 8192"),
    });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(8192);
  });

  it("falls back when /api/ps cannot be reached at all", async () => {
    route({ show: modelfile("num_ctx 8192") });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(8192);
  });

  it("falls back when the loaded model reports no context length", async () => {
    route({
      ps: loaded([{ model: MODEL }]),
      show: modelfile("num_ctx 2048"),
    });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(2048);
  });

  it("returns undefined when the Modelfile declares no num_ctx", async () => {
    route({ ps: loaded([]), show: modelfile("temperature 0.9\ntop_p 0.95") });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBeUndefined();
  });

  it("returns undefined when every source fails", async () => {
    route({});

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBeUndefined();
  });

  it("does not confuse num_ctx with another parameter ending in it", async () => {
    route({ ps: loaded([]), show: modelfile("custom_num_ctx 999\nnum_ctx 4096") });

    expect(await getContextWindow(freshBaseUrl(), MODEL)).toBe(4096);
  });

  it("caches the value per model instead of asking again", async () => {
    const baseUrl = freshBaseUrl();
    const fetchMock = route({ ps: loaded([{ model: MODEL, context_length: 16384 }]) });

    expect(await getContextWindow(baseUrl, MODEL)).toBe(16384);
    expect(await getContextWindow(baseUrl, MODEL)).toBe(16384);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps separate values for different models", async () => {
    const baseUrl = freshBaseUrl();
    route({
      ps: loaded([
        { model: "a:latest", context_length: 4096 },
        { model: "b:latest", context_length: 16384 },
      ]),
    });

    expect(await getContextWindow(baseUrl, "a:latest")).toBe(4096);
    expect(await getContextWindow(baseUrl, "b:latest")).toBe(16384);
  });

  it("does not cache a failed lookup", async () => {
    const baseUrl = freshBaseUrl();
    const fetchMock = route({ ps: loaded([]) });

    expect(await getContextWindow(baseUrl, MODEL)).toBeUndefined();
    expect(await getContextWindow(baseUrl, MODEL)).toBeUndefined();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  });
});
