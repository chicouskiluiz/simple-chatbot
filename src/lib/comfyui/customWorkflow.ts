import type { ComfyGraph, GraphNode, NodeLink, WorkflowInput } from "./workflow";

export const MAPPED_FIELDS = [
  "prompt",
  "negativePrompt",
  "seed",
  "width",
  "height",
  "batchSize",
] as const;

export type MappedField = (typeof MAPPED_FIELDS)[number];

export type InputKind = "string" | "number";

export const FIELD_KIND: Record<MappedField, InputKind> = {
  prompt: "string",
  negativePrompt: "string",
  seed: "number",
  width: "number",
  height: "number",
  batchSize: "number",
};

export interface InputTarget {
  node: string;
  input: string;
}

export type WorkflowMapping = Partial<Record<MappedField, InputTarget>>;

export interface CustomWorkflow {
  name: string;
  graph: ComfyGraph;
  mapping: WorkflowMapping;
  output: string | null;
}

export type WorkflowFileErrorCode = "notJson" | "uiFormat" | "notApiFormat" | "empty" | "brokenLink";

export class WorkflowFileError extends Error {
  constructor(
    readonly code: WorkflowFileErrorCode,
    readonly detail = "",
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "WorkflowFileError";
  }
}

const TEXT_INPUTS = ["text", "value", "string", "prompt"];
const NON_CONDITIONING_INPUTS = new Set(["clip", "model", "vae"]);
const SEED_INPUTS = ["seed", "noise_seed"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isLink(value: unknown): value is NodeLink {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "string" &&
    typeof value[1] === "number"
  );
}

function hasKind(value: unknown, kind: InputKind) {
  return kind === "number" ? typeof value === "number" && Number.isFinite(value) : typeof value === "string";
}

function byNodeId(a: string, b: string) {
  return Number(a) - Number(b) || a.localeCompare(b);
}

function toGraph(data: unknown): ComfyGraph {
  if (!isRecord(data)) throw new WorkflowFileError("notApiFormat");
  if (Array.isArray(data.nodes) && Array.isArray(data.links)) throw new WorkflowFileError("uiFormat");

  const entries = Object.entries(data);
  if (entries.length === 0) throw new WorkflowFileError("empty");

  const graph: ComfyGraph = {};
  for (const [id, node] of entries) {
    if (!isRecord(node) || typeof node.class_type !== "string" || !isRecord(node.inputs)) {
      throw new WorkflowFileError("notApiFormat", id);
    }
    const title = isRecord(node._meta) && typeof node._meta.title === "string" ? node._meta.title : "";
    graph[id] = { class_type: node.class_type, inputs: { ...node.inputs }, _meta: { title } };
  }

  for (const [id, node] of Object.entries(graph)) {
    for (const [input, value] of Object.entries(node.inputs)) {
      if (isLink(value) && !graph[value[0]]) {
        throw new WorkflowFileError("brokenLink", `${id}.${input} → ${value[0]}`);
      }
    }
  }

  return graph;
}

export function parseApiWorkflow(text: string): ComfyGraph {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new WorkflowFileError("notJson");
  }
  return toGraph(data);
}

export function nodeLabel(graph: ComfyGraph, id: string): string {
  const node = graph[id];
  const title = node._meta.title && node._meta.title !== node.class_type ? `${node._meta.title} ` : "";
  return `#${id} ${title}(${node.class_type})`;
}

export function mappableInputs(graph: ComfyGraph, kind: InputKind): InputTarget[] {
  return Object.keys(graph)
    .sort(byNodeId)
    .flatMap((node) =>
      Object.entries(graph[node].inputs)
        .filter(([, value]) => hasKind(value, kind))
        .map(([input]) => ({ node, input })),
    );
}

export function outputCandidates(graph: ComfyGraph): string[] {
  return Object.keys(graph)
    .filter((id) => isLink(graph[id].inputs.images))
    .sort(byNodeId);
}

function textSource(graph: ComfyGraph, link: NodeLink, seen: Set<string>): InputTarget | null {
  const id = link[0];
  if (seen.has(id)) return null;
  seen.add(id);

  const { inputs } = graph[id];
  const direct = TEXT_INPUTS.find((input) => typeof inputs[input] === "string");
  if (direct) return { node: id, input: direct };

  for (const [input, value] of Object.entries(inputs)) {
    if (!isLink(value) || NON_CONDITIONING_INPUTS.has(input)) continue;
    const found = textSource(graph, value, seen);
    if (found) return found;
  }
  return null;
}

function sameTarget(a: InputTarget | null, b: InputTarget | null) {
  return a !== null && b !== null && a.node === b.node && a.input === b.input;
}

function guessPrompts(graph: ComfyGraph): Pick<WorkflowMapping, "prompt" | "negativePrompt"> {
  const sampler = Object.keys(graph)
    .sort(byNodeId)
    .find((id) => isLink(graph[id].inputs.positive));
  if (!sampler) return {};

  const { positive, negative } = graph[sampler].inputs;
  const prompt = textSource(graph, positive as NodeLink, new Set());
  const negativePrompt = isLink(negative) ? textSource(graph, negative, new Set()) : null;

  return {
    ...(prompt && { prompt }),
    ...(negativePrompt && !sameTarget(prompt, negativePrompt) && { negativePrompt }),
  };
}

function guessSeed(graph: ComfyGraph): Pick<WorkflowMapping, "seed"> {
  for (const target of mappableInputs(graph, "number")) {
    if (SEED_INPUTS.includes(target.input)) return { seed: target };
  }
  return {};
}

function guessSize(graph: ComfyGraph): Pick<WorkflowMapping, "width" | "height" | "batchSize"> {
  const node = Object.keys(graph)
    .sort(byNodeId)
    .find((id) =>
      ["width", "height", "batch_size"].every((input) => hasKind(graph[id].inputs[input], "number")),
    );
  if (!node) return {};
  return {
    width: { node, input: "width" },
    height: { node, input: "height" },
    batchSize: { node, input: "batch_size" },
  };
}

export function guessMapping(graph: ComfyGraph): WorkflowMapping {
  return { ...guessPrompts(graph), ...guessSeed(graph), ...guessSize(graph) };
}

export function guessOutput(graph: ComfyGraph): string | null {
  const candidates = outputCandidates(graph);
  return candidates.find((id) => graph[id].class_type === "SaveImage") ?? candidates[0] ?? null;
}

export function createCustomWorkflow(name: string, graph: ComfyGraph): CustomWorkflow {
  return { name, graph, mapping: guessMapping(graph), output: guessOutput(graph) };
}

function isValidTarget(graph: ComfyGraph, field: MappedField, target: unknown): target is InputTarget {
  if (!isRecord(target) || typeof target.node !== "string" || typeof target.input !== "string") {
    return false;
  }
  const node = graph[target.node];
  return node !== undefined && hasKind(node.inputs[target.input], FIELD_KIND[field]);
}

export function normalizeCustomWorkflow(value: unknown): CustomWorkflow | null {
  if (!isRecord(value)) return null;

  let graph: ComfyGraph;
  try {
    graph = toGraph(value.graph);
  } catch {
    return null;
  }

  const storedMapping = isRecord(value.mapping) ? value.mapping : {};
  const mapping: WorkflowMapping = {};
  for (const field of MAPPED_FIELDS) {
    const target = storedMapping[field];
    if (isValidTarget(graph, field, target)) mapping[field] = { node: target.node, input: target.input };
  }

  const output = typeof value.output === "string" && graph[value.output] ? value.output : null;
  const name = typeof value.name === "string" ? value.name : "";

  return { name, graph, mapping, output };
}

function asPreview(node: GraphNode): GraphNode {
  return { class_type: "PreviewImage", inputs: { images: node.inputs.images }, _meta: node._meta };
}

export function applyWorkflow(workflow: CustomWorkflow, input: WorkflowInput): ComfyGraph {
  const graph = structuredClone(workflow.graph);
  const values: Record<MappedField, string | number> = { ...input };

  for (const field of MAPPED_FIELDS) {
    const target = workflow.mapping[field];
    if (target && graph[target.node]) graph[target.node].inputs[target.input] = values[field];
  }

  for (const [id, node] of Object.entries(graph)) {
    if (node.class_type === "SaveImage") graph[id] = asPreview(node);
  }

  return graph;
}
