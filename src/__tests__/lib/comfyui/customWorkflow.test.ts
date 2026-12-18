import { describe, expect, it } from "vitest";
import {
  WorkflowFileError,
  applyWorkflow,
  createCustomWorkflow,
  guessMapping,
  guessOutput,
  mappableInputs,
  normalizeCustomWorkflow,
  outputCandidates,
  parseApiWorkflow,
} from "@/lib/comfyui/customWorkflow";
import { buildWorkflow, type ComfyGraph, type WorkflowInput } from "@/lib/comfyui/workflow";

const INPUT: WorkflowInput = {
  prompt: "a lighthouse",
  negativePrompt: "blurry",
  seed: 99,
  width: 832,
  height: 1216,
  batchSize: 2,
};

const SDXL = {
  "3": {
    class_type: "KSampler",
    inputs: {
      seed: 156680208700286,
      steps: 20,
      cfg: 8,
      sampler_name: "euler",
      denoise: 1,
      model: ["4", 0],
      positive: ["6", 0],
      negative: ["7", 0],
      latent_image: ["5", 0],
    },
    _meta: { title: "KSampler" },
  },
  "4": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "sdxl.safetensors" } },
  "5": { class_type: "EmptyLatentImage", inputs: { width: 512, height: 512, batch_size: 1 } },
  "6": { class_type: "CLIPTextEncode", inputs: { text: "a cat", clip: ["4", 1] } },
  "7": { class_type: "CLIPTextEncode", inputs: { text: "text, watermark", clip: ["4", 1] } },
  "8": { class_type: "VAEDecode", inputs: { samples: ["3", 0], vae: ["4", 2] } },
  "9": { class_type: "SaveImage", inputs: { filename_prefix: "ComfyUI", images: ["8", 0] } },
};

function parse(data: unknown): ComfyGraph {
  return parseApiWorkflow(JSON.stringify(data));
}

function codeOf(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    return error instanceof WorkflowFileError ? error.code : "other";
  }
  return null;
}

describe("parseApiWorkflow", () => {
  it("reads an API export, filling a missing title", () => {
    const graph = parse(SDXL);

    expect(Object.keys(graph)).toHaveLength(7);
    expect(graph["3"]._meta.title).toBe("KSampler");
    expect(graph["4"]._meta.title).toBe("");
  });

  it("rejects text that is not JSON", () => {
    expect(codeOf(() => parseApiWorkflow("{ nope"))).toBe("notJson");
  });

  it("recognises the editor's format and says so, rather than calling it garbage", () => {
    expect(codeOf(() => parse({ nodes: [], links: [], version: 0.4 }))).toBe("uiFormat");
  });

  it("rejects anything that is not a map of nodes with a class and inputs", () => {
    expect(codeOf(() => parse([1, 2]))).toBe("notApiFormat");
    expect(codeOf(() => parse({ "1": { inputs: {} } }))).toBe("notApiFormat");
    expect(codeOf(() => parse({ "1": { class_type: "X", inputs: [] } }))).toBe("notApiFormat");
    expect(codeOf(() => parse({}))).toBe("empty");
  });

  it("rejects a link to a node that is not in the file, naming it", () => {
    const broken = { ...SDXL, "8": { class_type: "VAEDecode", inputs: { samples: ["42", 0] } } };

    expect(() => parse(broken)).toThrow("8.samples → 42");
    expect(codeOf(() => parse(broken))).toBe("brokenLink");
  });
});

describe("guessMapping", () => {
  it("finds every field in the stock SDXL workflow", () => {
    expect(guessMapping(parse(SDXL))).toEqual({
      prompt: { node: "6", input: "text" },
      negativePrompt: { node: "7", input: "text" },
      seed: { node: "3", input: "seed" },
      width: { node: "5", input: "width" },
      height: { node: "5", input: "height" },
      batchSize: { node: "5", input: "batch_size" },
    });
  });

  it("maps the built-in Chroma graph to the same nodes buildWorkflow writes", () => {
    expect(guessMapping(buildWorkflow(INPUT))).toEqual({
      prompt: { node: "748", input: "text" },
      negativePrompt: { node: "749", input: "text" },
      seed: { node: "718", input: "noise_seed" },
      width: { node: "737", input: "width" },
      height: { node: "737", input: "height" },
      batchSize: { node: "737", input: "batch_size" },
    });
  });

  it("follows conditioning nodes back to the text, but never through the clip link", () => {
    const graph = parse({
      ...SDXL,
      "10": { class_type: "FluxGuidance", inputs: { guidance: 3.5, conditioning: ["6", 0] } },
      "3": { ...SDXL["3"], inputs: { ...SDXL["3"].inputs, positive: ["10", 0] } },
    });

    expect(guessMapping(graph).prompt).toEqual({ node: "6", input: "text" });
  });

  it("leaves the negative unmapped when it leads back to the positive text", () => {
    const graph = parse({
      ...SDXL,
      "7": { class_type: "ConditioningZeroOut", inputs: { conditioning: ["6", 0] } },
    });

    const mapping = guessMapping(graph);
    expect(mapping.prompt).toEqual({ node: "6", input: "text" });
    expect(mapping.negativePrompt).toBeUndefined();
  });

  it("maps nothing it cannot find", () => {
    expect(guessMapping(parse({ "1": { class_type: "LoadImage", inputs: { image: "a.png" } } }))).toEqual(
      {},
    );
  });
});

describe("outputs", () => {
  it("offers every node fed images, and prefers SaveImage", () => {
    const graph = parse({
      ...SDXL,
      "10": { class_type: "PreviewImage", inputs: { images: ["8", 0] } },
    });

    expect(outputCandidates(graph)).toEqual(["9", "10"]);
    expect(guessOutput(graph)).toBe("9");
  });

  it("has no output to guess in a graph without one", () => {
    expect(guessOutput(parse({ "1": { class_type: "X", inputs: {} } }))).toBeNull();
  });
});

describe("mappableInputs", () => {
  it("lists only the inputs holding the right kind of value, never links", () => {
    const graph = parse(SDXL);

    expect(mappableInputs(graph, "string")).toEqual([
      { node: "3", input: "sampler_name" },
      { node: "4", input: "ckpt_name" },
      { node: "6", input: "text" },
      { node: "7", input: "text" },
      { node: "9", input: "filename_prefix" },
    ]);
    expect(mappableInputs(graph, "number").map((t) => `${t.node}.${t.input}`)).toEqual([
      "3.seed",
      "3.steps",
      "3.cfg",
      "3.denoise",
      "5.width",
      "5.height",
      "5.batch_size",
    ]);
  });
});

describe("applyWorkflow", () => {
  const workflow = createCustomWorkflow("sdxl.json", parse(SDXL));

  it("writes each mapped value and leaves the rest of the file alone", () => {
    const graph = applyWorkflow(workflow, INPUT);

    expect(graph["6"].inputs.text).toBe("a lighthouse");
    expect(graph["7"].inputs.text).toBe("blurry");
    expect(graph["3"].inputs).toMatchObject({ seed: 99, steps: 20, cfg: 8, sampler_name: "euler" });
    expect(graph["5"].inputs).toEqual({ width: 832, height: 1216, batch_size: 2 });
  });

  it("keeps the file's value for a field that is not mapped", () => {
    const { negativePrompt, ...rest } = workflow.mapping;
    void negativePrompt;

    expect(applyWorkflow({ ...workflow, mapping: rest }, INPUT)["7"].inputs.text).toBe("text, watermark");
  });

  it("sends SaveImage as PreviewImage, so nothing piles up in the output folder", () => {
    expect(applyWorkflow(workflow, INPUT)["9"]).toEqual({
      class_type: "PreviewImage",
      inputs: { images: ["8", 0] },
      _meta: { title: "" },
    });
  });

  it("does not touch the stored graph", () => {
    applyWorkflow(workflow, INPUT);

    expect(workflow.graph["6"].inputs.text).toBe("a cat");
    expect(workflow.graph["9"].class_type).toBe("SaveImage");
  });
});

describe("normalizeCustomWorkflow", () => {
  const stored = createCustomWorkflow("sdxl.json", parse(SDXL));

  it("keeps a valid stored workflow as it was", () => {
    expect(normalizeCustomWorkflow(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it("drops mapping entries and an output that point at nothing, or at the wrong kind of value", () => {
    const result = normalizeCustomWorkflow({
      ...stored,
      mapping: {
        prompt: { node: "404", input: "text" },
        seed: { node: "6", input: "text" },
        width: { node: "5", input: "width" },
      },
      output: "404",
    });

    expect(result?.mapping).toEqual({ width: { node: "5", input: "width" } });
    expect(result?.output).toBeNull();
  });

  it("returns null for anything that is not a usable workflow", () => {
    expect(normalizeCustomWorkflow(null)).toBeNull();
    expect(normalizeCustomWorkflow({ name: "x" })).toBeNull();
    expect(normalizeCustomWorkflow({ graph: { nodes: [], links: [] } })).toBeNull();
  });
});
