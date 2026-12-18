"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useT, type MessageKey } from "@/lib/i18n/translate";
import {
  FIELD_KIND,
  MAPPED_FIELDS,
  WorkflowFileError,
  createCustomWorkflow,
  mappableInputs,
  nodeLabel,
  outputCandidates,
  parseApiWorkflow,
  type CustomWorkflow,
  type InputTarget,
  type MappedField,
  type WorkflowFileErrorCode,
} from "@/lib/comfyui/customWorkflow";

interface ComfyWorkflowFieldProps {
  workflow: CustomWorkflow | null;
  fieldClass: string;
  onChange: (workflow: CustomWorkflow | null) => void;
}

const FILE_ERRORS: Record<WorkflowFileErrorCode, MessageKey> = {
  notJson: "comfyWorkflow.errNotJson",
  uiFormat: "comfyWorkflow.errUiFormat",
  notApiFormat: "comfyWorkflow.errNotApiFormat",
  empty: "comfyWorkflow.errEmpty",
  brokenLink: "comfyWorkflow.errBrokenLink",
};

const FIELD_LABELS: Record<MappedField, MessageKey> = {
  prompt: "comfyWorkflow.fieldPrompt",
  negativePrompt: "comfyWorkflow.fieldNegativePrompt",
  seed: "comfyWorkflow.fieldSeed",
  width: "comfyWorkflow.fieldWidth",
  height: "comfyWorkflow.fieldHeight",
  batchSize: "comfyWorkflow.fieldBatchSize",
};

const BUTTON_CLASS =
  "flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100";

function targetKey(target: InputTarget | undefined) {
  return target ? `${target.node}\u0000${target.input}` : "";
}

export function ComfyWorkflowField({ workflow, fieldClass, onChange }: ComfyWorkflowFieldProps) {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  const handleFile = async (file: File) => {
    try {
      const graph = parseApiWorkflow(await file.text());
      setError("");
      onChange(createCustomWorkflow(file.name, graph));
    } catch (e) {
      const code = e instanceof WorkflowFileError ? e.code : "notJson";
      const detail = e instanceof WorkflowFileError ? e.detail : "";
      setError(t(FILE_ERRORS[code], { file: file.name, detail }));
    }
  };

  const setTarget = (field: MappedField, key: string) => {
    if (!workflow) return;
    const mapping = { ...workflow.mapping };
    const [node, input] = key.split("\u0000");
    if (key) mapping[field] = { node, input };
    else delete mapping[field];
    onChange({ ...workflow, mapping });
  };

  const warnings: MessageKey[] = [];
  if (workflow && !workflow.mapping.prompt) warnings.push("comfyWorkflow.warnPrompt");
  if (workflow && !workflow.mapping.seed) warnings.push("comfyWorkflow.warnSeed");

  return (
    <div>
      <label className="mb-1.5 block text-sm text-zinc-400">{t("comfyWorkflow.label")}</label>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm text-zinc-200" title={workflow?.name}>
          {workflow ? workflow.name || t("comfyWorkflow.untitled") : t("comfyWorkflow.builtin")}
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} className={BUTTON_CLASS}>
          <Upload size={16} />
          {t("comfyWorkflow.upload")}
        </button>
        {workflow && (
          <button
            type="button"
            onClick={() => {
              setError("");
              onChange(null);
            }}
            className={BUTTON_CLASS}
          >
            {t("comfyWorkflow.useBuiltin")}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
      <p className="mt-1.5 text-xs text-zinc-500">{t("comfyWorkflow.hint")}</p>

      {workflow && (
        <div className="mt-3 space-y-3 rounded-lg border border-zinc-800 p-3">
          <p className="text-xs text-zinc-400">{t("comfyWorkflow.mapping")}</p>

          {MAPPED_FIELDS.map((field) => (
            <label key={field} className="block text-xs text-zinc-400">
              {t(FIELD_LABELS[field])}
              <select
                value={targetKey(workflow.mapping[field])}
                onChange={(e) => setTarget(field, e.target.value)}
                className={`mt-1 ${fieldClass}`}
              >
                <option value="">{t("comfyWorkflow.unmapped")}</option>
                {mappableInputs(workflow.graph, FIELD_KIND[field]).map((target) => (
                  <option key={targetKey(target)} value={targetKey(target)}>
                    {nodeLabel(workflow.graph, target.node)} · {target.input}
                  </option>
                ))}
              </select>
            </label>
          ))}

          <label className="block text-xs text-zinc-400">
            {t("comfyWorkflow.output")}
            <select
              value={workflow.output ?? ""}
              onChange={(e) => onChange({ ...workflow, output: e.target.value || null })}
              className={`mt-1 ${fieldClass}`}
            >
              <option value="">{t("comfyWorkflow.allOutputs")}</option>
              {outputCandidates(workflow.graph).map((id) => (
                <option key={id} value={id}>
                  {nodeLabel(workflow.graph, id)}
                </option>
              ))}
            </select>
          </label>

          {warnings.map((key) => (
            <p key={key} className="text-xs text-amber-400">
              {t(key)}
            </p>
          ))}
          <p className="text-xs text-zinc-500">{t("comfyWorkflow.mappingHint")}</p>
        </div>
      )}
    </div>
  );
}
