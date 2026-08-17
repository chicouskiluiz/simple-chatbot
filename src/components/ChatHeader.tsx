"use client";

import { useState } from "react";
import { updateChat, type Chat } from "@/lib/db";
import type { OllamaModel } from "@/lib/ollama";

interface ChatHeaderProps {
  chat: Chat;
  models: OllamaModel[];
}

export function ChatHeader({ chat, models }: ChatHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(chat.systemPrompt);

  // O rascunho parte do valor salvo toda vez que o editor abre.
  const toggleEditor = () => {
    if (!editing) setDraft(chat.systemPrompt);
    setEditing((v) => !v);
  };

  const save = async () => {
    await updateChat(chat.id, { systemPrompt: draft });
    setEditing(false);
  };

  // Modelo do chat pode não existir mais no servidor; ainda assim ele aparece na lista.
  const modelOptions = models.some((m) => m.name === chat.model)
    ? models.map((m) => m.name)
    : [chat.model, ...models.map((m) => m.name)].filter(Boolean);

  return (
    <header className="border-b border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-3 px-4 py-3">
        <h1 className="flex-1 truncate text-sm font-medium text-zinc-200">{chat.title}</h1>

        <select
          value={chat.model}
          onChange={(e) => updateChat(chat.id, { model: e.target.value })}
          title="Modelo deste chat"
          className="max-w-56 truncate rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300 outline-none focus:border-zinc-600"
        >
          {modelOptions.length === 0 && <option value="">Sem modelo</option>}
          {modelOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <button
          onClick={toggleEditor}
          className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
            editing
              ? "border-zinc-600 bg-zinc-800 text-zinc-100"
              : "border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
          }`}
        >
          System prompt
        </button>
      </div>

      {editing && (
        <div className="border-t border-zinc-800 px-4 py-3">
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            placeholder="Instruções que valem só para este chat…"
            className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-500"
          />
          <div className="mt-2 flex items-center justify-between">
            <p className="text-xs text-zinc-500">
              Vale a partir da próxima mensagem enviada neste chat.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setDraft(chat.systemPrompt);
                  setEditing(false);
                }}
                className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
              >
                Cancelar
              </button>
              <button
                onClick={save}
                className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-900 transition hover:bg-white"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
