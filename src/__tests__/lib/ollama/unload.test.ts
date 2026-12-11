import { afterEach, describe, expect, it, vi } from "vitest";
import { OllamaError, unloadModel } from "@/lib/ollama/client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("unloadModel", () => {
  it("posts keep_alive 0 for the model to /api/generate, without a doubled slash", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await unloadModel("http://ollama.test:11434/", "qwen");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://ollama.test:11434/api/generate");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ model: "qwen", keep_alive: 0 });
  });

  it("throws unreachable when Ollama cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(unloadModel("http://ollama.test:11434", "qwen")).rejects.toBeInstanceOf(
      OllamaError,
    );
  });
});
