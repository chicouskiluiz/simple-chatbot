"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { MessageBubble } from "./MessageBubble";
import { useDescribeError } from "@/lib/errors";
import { useT } from "@/lib/i18n";
import {
  addMessage,
  db,
  deleteMessagesFrom,
  titleFrom,
  updateChat,
  type Chat,
  type Message,
} from "@/lib/db";
import {
  getContextWindow,
  streamChat,
  type ChatMessage,
  type ChatStats,
  type OllamaModel,
} from "@/lib/ollama";

interface ChatViewProps {
  chat: Chat;
  baseUrl: string;
  models: OllamaModel[];
}

interface StreamState {
  content: string;
  thinking: string;
}

export function ChatView({ chat, baseUrl, models }: ChatViewProps) {
  const t = useT();
  const describeError = useDescribeError();
  const messages = useLiveQuery(
    () => db.messages.where("chatId").equals(chat.id).sortBy("createdAt"),
    [chat.id],
    [] as Message[],
  );

  const [stream, setStream] = useState<StreamState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);

  // Só acompanha a resposta se o usuário não tiver rolado para cima.
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el && pinnedRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, stream]);

  // O componente é remontado por chat (`key`), então sair dele cancela a geração.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const run = useCallback(
    async (history: Message[]) => {
      const payload: ChatMessage[] = [];
      if (chat.systemPrompt.trim()) {
        payload.push({ role: "system", content: chat.systemPrompt });
      }
      for (const m of history) {
        payload.push({ role: m.role, content: m.content });
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setStream({ content: "", thinking: "" });
      setError(null);

      let content = "";
      let thinking = "";
      let stats: ChatStats | undefined;

      try {
        stats = await streamChat(
          baseUrl,
          chat.model,
          payload,
          (delta) => {
            content += delta.content;
            thinking += delta.thinking;
            setStream({ content, thinking });
          },
          controller.signal,
        );

        // O modelo ainda está carregado agora, que é quando `/api/ps` sabe o contexto real.
        if (stats) {
          const contextWindow = await getContextWindow(baseUrl, chat.model).catch(() => undefined);
          stats = { ...stats, contextWindow };
        }
      } catch (e) {
        // Abortar é uma ação do usuário: guarda o que já veio, sem marcar erro.
        if (!(e instanceof DOMException && e.name === "AbortError")) {
          setError(describeError(e));
        }
      } finally {
        abortRef.current = null;
        setStream(null);
        if (content.trim() || thinking.trim()) {
          await addMessage(chat.id, "assistant", content, { thinking: thinking || undefined, stats });
        }
      }
    },
    [baseUrl, chat.id, chat.model, chat.systemPrompt, describeError],
  );

  const handleSend = async (text: string) => {
    if (messages.length === 0) {
      await updateChat(chat.id, { title: titleFrom(text) });
    }
    const message = await addMessage(chat.id, "user", text);
    await run([...messages, message]);
  };

  const handleResend = async (message: Message) => {
    const index = messages.findIndex((m) => m.id === message.id);
    if (index === -1) return;
    // Descarta a resposta anterior (e o que veio depois) antes de gerar de novo.
    const next = messages[index + 1];
    if (next) await deleteMessagesFrom(chat.id, next.createdAt);
    await run(messages.slice(0, index + 1));
  };

  const stop = () => abortRef.current?.abort();
  const noModel = !chat.model;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <ChatHeader chat={chat} models={models} />

      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {messages.length === 0 && !stream && (
            <div className="py-16 text-center text-sm text-zinc-600">
              <p>{t("chat.emptyTitle")}</p>
              <p className="mt-2">{t("chat.emptyHint")}</p>
            </div>
          )}

          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onResend={
                message.role === "user" && !stream ? () => handleResend(message) : undefined
              }
            />
          ))}

          {stream && (
            <MessageBubble
              streaming
              message={{
                id: "streaming",
                chatId: chat.id,
                role: "assistant",
                content: stream.content,
                thinking: stream.thinking || undefined,
                createdAt: 0,
              }}
            />
          )}

          {error && (
            <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}
        </div>
      </div>

      <Composer
        disabled={noModel}
        streaming={!!stream}
        onSend={handleSend}
        onStop={stop}
      />
    </div>
  );
}
