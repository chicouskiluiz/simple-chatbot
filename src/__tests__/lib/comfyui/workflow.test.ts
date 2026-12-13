import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHROMA_DEFAULT_NEGATIVE,
  CHROMA_FILES,
  CHROMA_SAMPLING,
  buildWorkflow,
  randomSeed,
  requiredNodeClasses,
  type WorkflowInput,
} from "@/lib/comfyui/workflow";

const INPUT: WorkflowInput = {
  prompt: "a house on a hill",
  negativePrompt: "blurry",
  seed: 12345,
  width: 768,
  height: 512,
  batchSize: 3,
};

function isLink(value: unknown): value is [string, number] {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === "string";
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildWorkflow", () => {
  it("puts each user value in the node that reads it", () => {
    const graph = buildWorkflow(INPUT);

    expect(graph["748"].inputs.text).toBe("a house on a hill");
    expect(graph["749"].inputs.text).toBe("blurry");
    expect(graph["718"].inputs.noise_seed).toBe(12345);
    expect(graph["737"].inputs).toEqual({ width: 768, height: 512, batch_size: 3 });
  });

  it("keeps the sampling settings of the validated Chroma workflow", () => {
    const graph = buildWorkflow(INPUT);

    expect(graph["694"].inputs.cfg).toBe(CHROMA_SAMPLING.cfg);
    expect(graph["751"].inputs).toMatchObject({ steps: 30, alpha: 0.4, beta: 0.4 });
    expect(graph["700"].inputs.sampler_name).toBe("euler");
    expect(graph["701"].inputs).toMatchObject({ shift: 1, sampling: "flow" });
    expect(graph["741"].inputs).toMatchObject({ min_padding: 0, min_length: 0 });
  });

  it("loads the model, the text encoder and the VAE by the expected file names", () => {
    const graph = buildWorkflow(INPUT);

    expect(graph["753"].inputs.unet_name).toBe(CHROMA_FILES.unet);
    expect(graph["733"].inputs).toMatchObject({ clip_name: CHROMA_FILES.textEncoder, type: "chroma" });
    expect(graph["710"].inputs.vae_name).toBe(CHROMA_FILES.vae);
  });

  it("wires the guider to the positive and the negative prompt, not the other way round", () => {
    const { "694": guider, "747": sampler } = buildWorkflow(INPUT);

    expect(guider.inputs.positive).toEqual(["748", 0]);
    expect(guider.inputs.negative).toEqual(["749", 0]);
    expect(sampler.inputs).toEqual({
      noise: ["718", 0],
      guider: ["694", 0],
      sampler: ["700", 0],
      sigmas: ["751", 0],
      latent_image: ["737", 0],
    });
  });

  it("only links to nodes that exist", () => {
    const graph = buildWorkflow(INPUT);

    for (const [id, node] of Object.entries(graph)) {
      for (const value of Object.values(node.inputs)) {
        if (isLink(value)) {
          expect(Object.keys(graph), `${id} links to ${value[0]}`).toContain(value[0]);
        }
      }
    }
  });

  it("ends in PreviewImage, so nothing piles up in ComfyUI's output folder", () => {
    const classes = Object.values(buildWorkflow(INPUT)).map((n) => n.class_type);

    expect(classes).toContain("PreviewImage");
    expect(classes).not.toContain("SaveImage");
  });

  it("does not share state between calls", () => {
    const first = buildWorkflow(INPUT);
    const second = buildWorkflow({ ...INPUT, prompt: "other" });

    expect(first["748"].inputs.text).toBe("a house on a hill");
    expect(second["748"].inputs.text).toBe("other");
  });
});

describe("requiredNodeClasses", () => {
  it("lists every class once, including the custom GGUF loader", () => {
    const classes = requiredNodeClasses();

    expect(new Set(classes).size).toBe(classes.length);
    expect(classes).toEqual(
      expect.arrayContaining(["UnetLoaderGGUF", "CLIPLoader", "VAELoader", "SamplerCustomAdvanced"]),
    );
  });
});

describe("randomSeed", () => {
  it("is a non-negative safe integer", () => {
    for (let i = 0; i < 50; i++) {
      const seed = randomSeed();
      expect(Number.isSafeInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
    }
  });

  it("stays a safe integer even when every random bit is set", () => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation(((array: Uint32Array) => {
      array[0] = 0xffffffff;
      array[1] = 0xffffffff;
      return array;
    }) as typeof crypto.getRandomValues);

    expect(randomSeed()).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("does not repeat itself", () => {
    expect(new Set(Array.from({ length: 100 }, randomSeed)).size).toBe(100);
  });
});

describe("CHROMA_DEFAULT_NEGATIVE", () => {
  it("is not empty", () => {
    expect(CHROMA_DEFAULT_NEGATIVE.length).toBeGreaterThan(20);
  });
});
