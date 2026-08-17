"use client";

import { useEffect, useState } from "react";
import { getVersion, type OllamaModel } from "@/lib/ollama";
import type { Settings } from "@/lib/settings";

interface SettingsDialogProps {
  settings: Settings;
  models: OllamaModel[];
  onSave: (changes: Partial<Settings>) => void;
  onClose: () => void;
}

export function SettingsDialog({ settings, models, onSave, onClose }: SettingsDialogProps) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [defaultModel, setDefaultModel] = useState(settings.defaultModel);
  const [defaultSystemPrompt, setDefaultSystemPrompt] = useState(settings.defaultSystemPrompt);
  const [test, setTest] = useState<{ state: "idle" | "testing" | "ok" | "fail"; msg: string }>({
    state: "idle",
    msg: "",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const testConnection = async () => {
    setTest({ state: "testing", msg: "" });
    try {
      const version = await getVersion(baseUrl);
      setTest({ state: "ok", msg: `Conectado — Ollama ${version}` });
    } catch (error) {
      setTest({ state: "fail", msg: describeError(error) });
    }
  };

  // A lista de modelos se refaz sozinha quando o endereço muda.
  const handleSave = () => {
    onSave({ baseUrl: baseUrl.trim(), defaultModel, defaultSystemPrompt });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">Configurações</h2>

        <div className="mt-5 space-y-5">
          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">Endereço do Ollama</label>
            <div className="flex gap-2">
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="http://192.168.1.4:11434"
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
              />
              <button
                onClick={testConnection}
                disabled={test.state === "testing"}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
              >
                {test.state === "testing" ? "..." : "Testar"}
              </button>
            </div>
            {test.state !== "idle" && test.state !== "testing" && (
              <p
                className={`mt-1.5 text-xs ${
                  test.state === "ok" ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {test.msg}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">Modelo padrão</label>
            <select
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            >
              {models.length === 0 && <option value="">Nenhum modelo encontrado</option>}
              {models.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-zinc-500">
              Usado ao criar um chat novo. Cada chat guarda o modelo escolhido.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-zinc-400">System prompt padrão</label>
            <textarea
              value={defaultSystemPrompt}
              onChange={(e) => setDefaultSystemPrompt(e.target.value)}
              rows={4}
              className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm outline-none focus:border-zinc-500"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
          >
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

export function describeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "Failed to fetch" || message.includes("NetworkError")) {
    return "Não foi possível alcançar o Ollama. Confira o endereço, se o serviço está no ar e se OLLAMA_ORIGINS permite este navegador.";
  }
  return message;
}
