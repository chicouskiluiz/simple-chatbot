"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { ChatView } from "@/components/ChatView";
import { NewChatDialog } from "@/components/NewChatDialog";
import { ProfilesDialog } from "@/components/ProfilesDialog";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Sidebar } from "@/components/Sidebar";
import { createChat, db, type Profile } from "@/lib/db/database";
import { useDescribeError } from "@/lib/i18n/errors";
import { useLocale, useT } from "@/lib/i18n/translate";
import { configFromProfile } from "@/lib/profiles/profileConfig";
import { listModels, type OllamaModel } from "@/lib/ollama/client";
import { useSettings } from "@/lib/settings/appSettings";
import { useStoresReady } from "@/lib/storage/useStoresReady";

interface Connection {
  models: OllamaModel[];
  error: string | null;
}

function App() {
  const t = useT();
  const { locale } = useLocale();
  const describeError = useDescribeError();
  const { settings, save } = useSettings();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>({ models: [], error: null });
  const [showSettings, setShowSettings] = useState(false);
  const [showProfiles, setShowProfiles] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);

  const chats = useLiveQuery(() => db.chats.orderBy("updatedAt").reverse().toArray(), [], []);
  const activeChat = chats.find((c) => c.id === selectedId) ?? chats[0] ?? null;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const controller = new AbortController();
    listModels(settings.baseUrl, controller.signal)
      .then((models) => setConnection({ models, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setConnection({ models: [], error: describeError(error) });
      });
    return () => controller.abort();
  }, [describeError, settings.baseUrl]);

  const handleCreateChat = async (profile: Profile | null) => {
    const chat = profile
      ? await createChatFromProfile(profile)
      : await createChat(
          settings.defaultModel || connection.models[0]?.name || "",
          settings.defaultSystemPrompt || t("prompt.default"),
        );

    setShowNewChat(false);
    setSelectedId(chat.id);
  };

  const createChatFromProfile = (profile: Profile) => {
    const { model, systemPrompt, options, imagePrompts } = configFromProfile(profile);
    return createChat(model, systemPrompt, options, profile.id, imagePrompts);
  };

  const modelCount = connection.models.length;

  return (
    <div className="flex h-full">
      <Sidebar
        activeChatId={activeChat?.id ?? null}
        onSelect={setSelectedId}
        onNewChat={() => setShowNewChat(true)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenProfiles={() => setShowProfiles(true)}
        connection={{
          ok: !connection.error,
          label: connection.error
            ? t("sidebar.offline")
            : settings.baseUrl.replace(/^https?:\/\//, ""),
        }}
      />

      {activeChat ? (
        <ChatView
          key={activeChat.id}
          chat={activeChat}
          baseUrl={settings.baseUrl}
          image={settings.image}
          scene={settings.scene}
          models={connection.models}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-xl font-semibold text-zinc-200">Simple Chatbot</h1>
          <p className="max-w-md text-sm text-zinc-500">
            {connection.error ??
              t(modelCount === 1 ? "home.connectedOne" : "home.connectedOther", {
                url: settings.baseUrl,
                count: modelCount,
              })}
          </p>
          <button
            onClick={() => setShowNewChat(true)}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white"
          >
            {t("home.createFirst")}
          </button>
        </div>
      )}

      {showNewChat && (
        <NewChatDialog
          models={connection.models}
          onCreate={handleCreateChat}
          onClose={() => setShowNewChat(false)}
        />
      )}

      {showProfiles && (
        <ProfilesDialog
          models={connection.models}
          defaultModel={settings.defaultModel}
          onClose={() => setShowProfiles(false)}
        />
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

export default function Home() {
  const ready = useStoresReady();
  return ready ? <App /> : null;
}
