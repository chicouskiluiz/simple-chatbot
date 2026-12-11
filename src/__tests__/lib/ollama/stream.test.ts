import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import { OllamaError, streamChat, type StreamDelta } from "@/lib/ollama/client";

const BASE_URL = "http://ollama.test:11434";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

function line(payload: Record<string, unknown>) {
  return `${JSON.stringify(payload)}\n`;
}

function content(text: string) {
  return line({ message: { role: "assistant", content: text }, done: false });
}

function respondWith(chunks: string[]) {
  const fetchMock = vi.fn(async () => new Response(streamOf(chunks), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function collect(chunks: string[]) {
  respondWith(chunks);
  const deltas: StreamDelta[] = [];
  const stats = await streamChat(BASE_URL, "m", [], (d) => deltas.push(d));
  return {
    stats,
    content: deltas.map((d) => d.content).join(""),
    thinking: deltas.map((d) => d.thinking).join(""),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("streamChat NDJSON parsing", () => {
  it("joins a JSON line split across two network chunks", async () => {
    const whole = content("hello");
    const cut = Math.floor(whole.length / 2);
    const result = await collect([whole.slice(0, cut), whole.slice(cut)]);

    expect(result.content).toBe("hello");
  });

  it("handles several lines arriving in a single chunk", async () => {
    const result = await collect([content("a") + content("b") + content("c")]);

    expect(result.content).toBe("abc");
  });

  it("reads a final line that has no trailing newline", async () => {
    const result = await collect([
      content("a"),
      JSON.stringify({ message: { role: "assistant", content: "b" }, done: false }),
    ]);

    expect(result.content).toBe("ab");
  });

  it("ignores blank lines", async () => {
    const result = await collect([content("a"), "\n", "  \n", content("b")]);

    expect(result.content).toBe("ab");
  });

  it("captures stats from the final chunk", async () => {
    const result = await collect([
      content("hi"),
      line({
        model: "qwen",
        message: { role: "assistant", content: "" },
        done: true,
        done_reason: "stop",
        total_duration: 1587309500,
        load_duration: 215521800,
        prompt_eval_count: 34,
        prompt_eval_duration: 205070000,
        eval_count: 70,
        eval_duration: 1069642000,
      }),
    ]);

    expect(result.stats).toEqual({
      model: "qwen",
      doneReason: "stop",
      totalDuration: 1587309500,
      loadDuration: 215521800,
      promptEvalCount: 34,
      promptEvalDuration: 205070000,
      evalCount: 70,
      evalDuration: 1069642000,
    });
  });

  it("returns undefined stats when no chunk is marked done", async () => {
    const result = await collect([content("hi")]);

    expect(result.stats).toBeUndefined();
  });

  it("throws the error reported inside the stream", async () => {
    respondWith([content("hi"), line({ error: "model not found" })]);

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toThrow("model not found");
  });

  it("throws OllamaError with code empty when the response has no body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 200 })),
    );

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toMatchObject({
      code: "empty",
    });
  });

  it("reports a failed fetch as unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toMatchObject({
      code: "unreachable",
    });
  });

  it("keeps an abort as AbortError instead of unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("aborted", "AbortError");
      }),
    );

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toBeInstanceOf(DOMException);
  });

  it("surfaces the server message on an HTTP error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("model requires more memory", { status: 500 })),
    );

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toMatchObject({
      code: "server",
      status: 500,
      message: "model requires more memory",
    });
  });

  it("falls back to code status when the error body is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );

    await expect(streamChat(BASE_URL, "m", [], () => {})).rejects.toMatchObject({
      code: "status",
      status: 404,
    });
  });

  it("sends the model, messages and stream flag", async () => {
    const fetchMock = respondWith([content("hi")]);
    await streamChat(BASE_URL, "qwen", [{ role: "user", content: "oi" }], () => {});

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/api/chat`);
    expect(JSON.parse(init.body as string)).toEqual({
      model: "qwen",
      messages: [{ role: "user", content: "oi" }],
      stream: true,
    });
  });

  it("sends options under their snake_case API names, and think outside them", async () => {
    const fetchMock = respondWith([content("hi")]);
    await streamChat(BASE_URL, "qwen", [], () => {}, {
      temperature: 0.3,
      topK: 20,
      topP: 0.8,
      minP: 0.05,
      numCtx: 8192,
      numPredict: -1,
      think: "high",
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      model: "qwen",
      messages: [],
      stream: true,
      think: "high",
      options: {
        temperature: 0.3,
        top_k: 20,
        top_p: 0.8,
        min_p: 0.05,
        num_ctx: 8192,
        num_predict: -1,
      },
    });
  });

  it("sends think: false as a boolean rather than dropping it", async () => {
    const fetchMock = respondWith([content("hi")]);
    await streamChat(BASE_URL, "qwen", [], () => {}, { ...DEFAULT_CHAT_OPTIONS, think: false });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ think: false });
  });

  it("omits options entirely when none are given", async () => {
    const fetchMock = respondWith([content("hi")]);
    await streamChat(BASE_URL, "qwen", [], () => {});

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).not.toHaveProperty("options");
  });
});

describe("streamChat think tag splitting", () => {
  it("separates a think block from the answer", async () => {
    const result = await collect([content("<think>reasoning</think>answer")]);

    expect(result.thinking).toBe("reasoning");
    expect(result.content).toBe("answer");
  });

  it("joins an opening tag split across chunks", async () => {
    const result = await collect([content("<thi"), content("nk>why</think>done")]);

    expect(result.thinking).toBe("why");
    expect(result.content).toBe("done");
  });

  it("joins a closing tag split across chunks", async () => {
    const result = await collect([content("<think>why</thi"), content("nk>done")]);

    expect(result.thinking).toBe("why");
    expect(result.content).toBe("done");
  });

  it("joins a tag split one character at a time", async () => {
    const result = await collect("<think>hm</think>ok".split("").map(content));

    expect(result.thinking).toBe("hm");
    expect(result.content).toBe("ok");
  });

  it("keeps a lone angle bracket that never becomes a tag", async () => {
    const result = await collect([content("2 < 3 and 4 > 1")]);

    expect(result.content).toBe("2 < 3 and 4 > 1");
    expect(result.thinking).toBe("");
  });

  it("keeps text that only looks like the start of a tag", async () => {
    const result = await collect([content("a </thin"), content("g> b")]);

    expect(result.content).toBe("a </thing> b");
    expect(result.thinking).toBe("");
  });

  it("flushes an unclosed think block when the stream ends", async () => {
    const result = await collect([content("<think>cut off here")]);

    expect(result.thinking).toBe("cut off here");
    expect(result.content).toBe("");
  });

  it("flushes buffered text that is a partial tag when the stream ends", async () => {
    const result = await collect([content("answer <thi")]);

    expect(result.content).toBe("answer <thi");
  });

  it("keeps content that comes before the think block", async () => {
    const result = await collect([content("before <think>why</think> after")]);

    expect(result.content).toBe("before  after");
    expect(result.thinking).toBe("why");
  });

  it("handles more than one think block", async () => {
    const result = await collect([content("<think>one</think>a<think>two</think>b")]);

    expect(result.thinking).toBe("onetwo");
    expect(result.content).toBe("ab");
  });

  it("reads the thinking field when the model sends it separately", async () => {
    const result = await collect([
      line({ message: { role: "assistant", content: "", thinking: "field" }, done: false }),
      content("answer"),
    ]);

    expect(result.thinking).toBe("field");
    expect(result.content).toBe("answer");
  });
});

describe("OllamaError", () => {
  it("uses the code as message when none is given", () => {
    expect(new OllamaError("unreachable").message).toBe("unreachable");
  });
});
