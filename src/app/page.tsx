"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { ChatView } from "@/components/ChatView";
import { SettingsDialog, describeError } from "@/components/SettingsDialog";
import { Sidebar } from "@/components/Sidebar";
import { createChat, db } from "@/lib/db";
import { listModels, type OllamaModel } from "@/lib/ollama";
import { useSettings } from "@/lib/settings";

interface Connection {
  models: OllamaModel[];
  error: string | null;
}

export default function Home() {
  const { settings, save } = useSettings();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>({ models: [], error: null });
  const [showSettings, setShowSettings] = useState(false);

  const chats = useLiveQuery(() => db.chats.orderBy("updatedAt").reverse().toArray(), [], []);
  // Sem seleção explícita, abre o chat mais recente em vez de uma tela vazia.
  const activeChat = chats.find((c) => c.id === selectedId) ?? chats[0] ?? null;

  // Busca os modelos disponíveis; trocar o endereço descarta a busca anterior.
  useEffect(() => {
    const controller = new AbortController();
    listModels(settings.baseUrl, controller.signal)
      .then((models) => setConnection({ models, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setConnection({ models: [], error: describeError(error) });
      });
    return () => controller.abort();
  }, [settings.baseUrl]);

  const handleNewChat = async () => {
    const model = settings.defaultModel || connection.models[0]?.name || "";
    const chat = await createChat(model, settings.defaultSystemPrompt);
    setSelectedId(chat.id);
  };

  return (
    <div className="flex h-full">
      <Sidebar
        activeChatId={activeChat?.id ?? null}
        onSelect={setSelectedId}
        onNewChat={handleNewChat}
        onOpenSettings={() => setShowSettings(true)}
        connection={{
          ok: !connection.error,
          label: connection.error ? "Ollama offline" : settings.baseUrl.replace(/^https?:\/\//, ""),
        }}
      />

      {activeChat ? (
        <ChatView
          key={activeChat.id}
          chat={activeChat}
          baseUrl={settings.baseUrl}
          models={connection.models}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-xl font-semibold text-zinc-200">Simple Chatbot</h1>
          <p className="max-w-md text-sm text-zinc-500">
            {connection.error ??
              `Conectado a ${settings.baseUrl} — ${connection.models.length} modelo(s) disponível(is).`}
          </p>
          <button
            onClick={handleNewChat}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
          >
            Criar primeiro chat
          </button>
        </div>
      )}

      {showSettings && (
        <SettingsDialog
          settings={settings}
          models={connection.models}
          onSave={save}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
