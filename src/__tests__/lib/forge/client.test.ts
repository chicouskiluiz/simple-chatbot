import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_IMAGE_PARAMS,
  ForgeError,
  generateImages,
  listCheckpoints,
  normalizeImageParams,
  unloadCheckpoint,
} from "@/lib/forge/client";

const BASE_URL = "http://forge.test:7860/";
const PNG_BYTES = [137, 80, 78, 71, 13, 10, 26, 10];
const PNG_BASE64 = btoa(String.fromCharCode(...PNG_BYTES));

function respondWith(body: unknown, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function bodyOf(fetchMock: ReturnType<typeof respondWith>, call = 0) {
  const [, init] = fetchMock.mock.calls[call] as unknown as [string, RequestInit];
  return JSON.parse(init.body as string);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("generateImages", () => {
  it("posts the Forge field names to txt2img, without a doubled slash", async () => {
    const fetchMock = respondWith({ images: [PNG_BASE64] });

    await generateImages(BASE_URL, "um gato");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://forge.test:7860/sdapi/v1/txt2img");
    expect(init.method).toBe("POST");
    expect(bodyOf(fetchMock)).toEqual({
      prompt: "um gato",
      negative_prompt: DEFAULT_IMAGE_PARAMS.negativePrompt,
      steps: 25,
      cfg_scale: 7,
      width: 1024,
      height: 1024,
      batch_size: 1,
    });
  });

  it("asks for the batch size it was given", async () => {
    const fetchMock = respondWith({ images: [PNG_BASE64, PNG_BASE64, PNG_BASE64] });

    await generateImages(BASE_URL, "x", undefined, DEFAULT_IMAGE_PARAMS, 3);

    expect(bodyOf(fetchMock).batch_size).toBe(3);
  });

  it("returns one png blob per image, with the same bytes", async () => {
    respondWith({ images: [PNG_BASE64, PNG_BASE64] });

    const blobs = await generateImages(BASE_URL, "x", undefined, DEFAULT_IMAGE_PARAMS, 2);

    expect(blobs).toHaveLength(2);
    for (const blob of blobs) {
      expect(blob.type).toBe("image/png");
      expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual(PNG_BYTES);
    }
  });

  it("drops images beyond the batch size, such as a grid some servers append", async () => {
    respondWith({ images: [PNG_BASE64, PNG_BASE64, PNG_BASE64] });

    expect(await generateImages(BASE_URL, "x", undefined, DEFAULT_IMAGE_PARAMS, 2)).toHaveLength(2);
  });

  it("sends the negative prompt it was given, and an empty one as empty", async () => {
    const fetchMock = respondWith({ images: [PNG_BASE64] });

    await generateImages(BASE_URL, "x", undefined, { ...DEFAULT_IMAGE_PARAMS, negativePrompt: "blurry" });
    await generateImages(BASE_URL, "x", undefined, { ...DEFAULT_IMAGE_PARAMS, negativePrompt: "" });

    expect([bodyOf(fetchMock, 0).negative_prompt, bodyOf(fetchMock, 1).negative_prompt]).toEqual([
      "blurry",
      "",
    ]);
  });

  it("throws empty when the response carries no image", async () => {
    respondWith({ images: [] });

    await expect(generateImages(BASE_URL, "x")).rejects.toMatchObject({ code: "empty" });
  });

  it("throws status with the HTTP code on a non-2xx answer", async () => {
    respondWith({ detail: "boom" }, 500);

    await expect(generateImages(BASE_URL, "x")).rejects.toMatchObject({
      code: "status",
      status: 500,
    });
  });

  it("throws unreachable when fetch itself fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(generateImages(BASE_URL, "x")).rejects.toBeInstanceOf(ForgeError);
    await expect(generateImages(BASE_URL, "x")).rejects.toMatchObject({ code: "unreachable" });
  });

  it("lets an abort through untouched instead of calling it unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("aborted", "AbortError");
      }),
    );

    await expect(generateImages(BASE_URL, "x")).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("listCheckpoints", () => {
  it("returns the checkpoint titles", async () => {
    respondWith([{ title: "sdxl.safetensors [abc]" }, { title: "flux.safetensors [def]" }]);

    expect(await listCheckpoints(BASE_URL)).toEqual([
      "sdxl.safetensors [abc]",
      "flux.safetensors [def]",
    ]);
  });
});

describe("normalizeImageParams", () => {
  it("keeps valid values and rounds the cfg to one decimal", () => {
    expect(
      normalizeImageParams({
        steps: 4,
        cfgScale: 1.04,
        width: 768,
        height: 512,
        negativePrompt: "blurry",
      }),
    ).toEqual({ steps: 4, cfgScale: 1, width: 768, height: 512, negativePrompt: "blurry" });
  });

  it("clamps out-of-range numbers instead of rejecting them", () => {
    expect(normalizeImageParams({ steps: 0, cfgScale: 99, width: 10, height: 99999 })).toEqual({
      steps: 1,
      cfgScale: 30,
      width: 64,
      height: 2048,
      negativePrompt: DEFAULT_IMAGE_PARAMS.negativePrompt,
    });
  });

  it("keeps an empty negative prompt, since clearing it is how to turn it off", () => {
    expect(normalizeImageParams({ negativePrompt: "" }).negativePrompt).toBe("");
  });

  it("falls back to the default negative prompt only when it is missing or not a string", () => {
    expect(normalizeImageParams({}).negativePrompt).toBe(DEFAULT_IMAGE_PARAMS.negativePrompt);
    expect(normalizeImageParams({ negativePrompt: 5 } as never).negativePrompt).toBe(
      DEFAULT_IMAGE_PARAMS.negativePrompt,
    );
  });

  it("snaps sizes to a multiple of 8", () => {
    const { width, height } = normalizeImageParams({ width: 1021, height: 517 });

    expect(width).toBe(1024);
    expect(height).toBe(520);
  });

  it("falls back to the defaults for NaN and missing fields", () => {
    expect(normalizeImageParams({ steps: NaN, cfgScale: Number("abc") })).toEqual(
      DEFAULT_IMAGE_PARAMS,
    );
  });
});

describe("unloadCheckpoint", () => {
  it("posts to unload-checkpoint, without a doubled slash", async () => {
    const fetchMock = respondWith({});

    await unloadCheckpoint(BASE_URL);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://forge.test:7860/sdapi/v1/unload-checkpoint");
    expect(init.method).toBe("POST");
  });

  it("throws status when Forge refuses", async () => {
    respondWith({ detail: "no" }, 500);

    await expect(unloadCheckpoint(BASE_URL)).rejects.toMatchObject({ code: "status", status: 500 });
  });
});
