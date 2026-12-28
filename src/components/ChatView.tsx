"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatHeader } from "./ChatHeader";
import { SceneReviewDialog } from "./SceneReviewDialog";
import { Composer } from "./Composer";
import { ImageGallery } from "./ImageGallery";
import { MessageBubble } from "./MessageBubble";
import { useDescribeError } from "@/lib/i18n/errors";
import { useT } from "@/lib/i18n/translate";
import { drawAndStore } from "@/lib/image/draw";
import { imageJobs, useImageJobs } from "@/lib/image/jobs";
import { overrideImagePrompts, withComplement } from "@/lib/image/prompt";
import { sceneReviews, useSceneReviews } from "@/lib/image/review";
import { describeScene } from "@/lib/image/scene";
import {
  countAfter,
  isImageAnswer,
  isImageOnly,
  isLastAnswer,
  isUnansweredQuestion,
  textHistory,
} from "@/lib/chat/messages";
import { newId } from "@/lib/storage/uuid";
import { withOptions } from "@/lib/chat/chatOptions";
import type { ImageSettings } from "@/lib/settings/imageSettings";
import type { SceneSettings } from "@/lib/settings/sceneSettings";
import { formatEta, type ProgressReport } from "@/lib/ui/progress";
import { chatImages } from "@/lib/ui/gallery";
import { nextPinned } from "@/lib/ui/scroll";
import {
  addMessage,
  db,
  deleteMessage,
  deleteMessagesFrom,
  messagesUpTo,
  removeGeneration,
  removeImage,
  saveGeneration,
  titleFrom,
  updateChat,
  updateMessage,
  type Chat,
  type Message,
} from "@/lib/db/database";
import {
  streamChat,
  unloadModel,
  type ChatMessage,
  type ChatStats,
  type OllamaModel,
} from "@/lib/ollama/client";

interface ChatViewProps {
  chat: Chat;
  baseUrl: string;
  image: ImageSettings;
  scene: SceneSettings;
  models: OllamaModel[];
}

type ImagePhase = "describing" | "reviewing" | "drawing";

interface StreamState {
  content: string;
  thinking: string;
}

async function unloadModels(baseUrl: string, enabled: boolean, names: string[]) {
  if (!enabled || imageJobs.isChatStreaming()) return;
  const targets = [...new Set(names.filter(Boolean))];
  await Promise.allSettled(targets.map((name) => unloadModel(baseUrl, name)));
}

function removedMessage(): never {
  throw new DOMException("message removed", "AbortError");
}

export function ChatView({
  chat,
  baseUrl,
  image: globalImage,
  scene,
  models,
}: ChatViewProps) {
  const t = useT();
  const image = useMemo(
    () => overrideImagePrompts(globalImage, chat.imagePrompts),
    [globalImage, chat.imagePrompts],
  );
  const describeError = useDescribeError();
  const messages = useLiveQuery(
    () => db.messages.where("chatId").equals(chat.id).sortBy("createdAt"),
    [chat.id],
    [] as Message[],
  );

  const jobsSnapshot = useImageJobs();
  const chatJobs = jobsSnapshot.jobs.filter((job) => job.chatId === chat.id);
  const pendingReview = useSceneReviews().requests.find((request) => request.chatId === chat.id);

  const [stream, setStream] = useState<StreamState | null>(null);
  const [phase, setPhase] = useState<ImagePhase | null>(null);
  const [progress, setProgress] = useState<ProgressReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const lastTopRef = useRef(0);
  const [showJump, setShowJump] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = nextPinned(pinnedRef.current, el, lastTopRef.current);
    lastTopRef.current = el.scrollTop;
    setShowJump(!pinnedRef.current);
  };

  const stickToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !pinnedRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
    lastTopRef.current = el.scrollTop;
  }, []);

  const jumpToLatest = () => {
    pinnedRef.current = true;
    setShowJump(false);
    stickToBottom();
  };

  useEffect(() => {
    stickToBottom();
  }, [messages, stream, stickToBottom]);

  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;

    const observer = new ResizeObserver(stickToBottom);
    observer.observe(el);
    observer.observe(content);
    return () => observer.disconnect();
  }, [stickToBottom]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const run = useCallback(
    async (history: Message[], continuation = false) => {
      const payload: ChatMessage[] = [];
      if (chat.systemPrompt.trim()) {
        payload.push({ role: "system", content: chat.systemPrompt });
      }
      for (const m of textHistory(history)) {
        payload.push({ role: m.role, content: m.content });
      }
      // Never stored: it tells the model to move on, and keeps the payload from ending
      // on two assistant messages, which Ollama rejects with a 400.
      if (continuation) {
        payload.push({ role: "user", content: t("prompt.continue") });
      }

      const options = withOptions(chat.options);

      const controller = new AbortController();
      abortRef.current = controller;
      pinnedRef.current = true;
      setStream({ content: "", thinking: "" });
      setError(null);
      imageJobs.setChatStreaming(true);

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
          options,
          controller.signal,
        );

        if (stats) stats = { ...stats, contextWindow: options.numCtx };
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) {
          setError(describeError(e));
        }
      } finally {
        abortRef.current = null;
        imageJobs.setChatStreaming(false);
        setStream(null);
        if (content.trim() || thinking.trim()) {
          await addMessage(chat.id, "assistant", content, { thinking: thinking || undefined, stats });
        }
      }
    },
    [baseUrl, chat.id, chat.model, chat.options, chat.systemPrompt, describeError, t],
  );

  const sceneModel = scene.model || chat.model;

  const unload = useCallback(
    (...names: string[]) => unloadModels(baseUrl, image.unloadOllamaBeforeImage, names),
    [baseUrl, image.unloadOllamaBeforeImage],
  );

  const sceneStrings = useCallback(
    () => ({
      roleUser: t("prompt.sceneRoleUser"),
      roleAssistant: t("prompt.sceneRoleAssistant"),
      system: t("prompt.scene"),
      context: t("prompt.sceneContext"),
      conversation: t("prompt.sceneConversation"),
      request: t("prompt.sceneRequest"),
    }),
    [t],
  );

  const runImageJob = useCallback(
    async (job: (signal: AbortSignal) => Promise<void>) => {
      const controller = new AbortController();
      abortRef.current = controller;
      pinnedRef.current = true;
      setError(null);

      try {
        await job(controller.signal);
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) {
          setError(describeError(e));
        }
      } finally {
        abortRef.current = null;
        setPhase(null);
        setProgress(null);
      }
    },
    [describeError],
  );

  const imageForPrompt = useCallback(
    (): ImageSettings =>
      scene.reviewDescription ? { ...image, complementaryPrompt: "" } : image,
    [image, scene.reviewDescription],
  );

  const reviewPrompt = useCallback(
    (description: string, regenerate: () => Promise<string>, signal: AbortSignal) => {
      if (!scene.reviewDescription) return Promise.resolve(description);
      const complete = (text: string) => withComplement(text, image.complementaryPrompt);
      return sceneReviews.request({
        chatId: chat.id,
        prompt: complete(description),
        signal,
        regenerate: async () => complete(await regenerate()),
      });
    },
    [chat.id, image.complementaryPrompt, scene.reviewDescription],
  );

  const render = useCallback(
    async (prompt: string, caption: string, signal: AbortSignal) => {
      setPhase("drawing");
      setProgress(null);

      await drawAndStore(imageForPrompt(), prompt, signal, setProgress, async (images) => {
        await addMessage(chat.id, "assistant", caption, { images });
      });
    },
    [chat.id, imageForPrompt],
  );

  const draw = useCallback(
    (prompt: string, caption = "") =>
      runImageJob(async (signal) => {
        setPhase("drawing");
        await unload(chat.model, scene.model);
        await render(prompt, caption, signal);
      }),
    [chat.model, render, runImageJob, scene.model, unload],
  );

  const describeAndDraw = useCallback(
    (upTo: Message[]) =>
      runImageJob(async (signal) => {
        const describe = async () => {
          try {
            const text = await describeScene({
              baseUrl,
              model: sceneModel,
              scene,
              chatSystemPrompt: chat.systemPrompt,
              upTo,
              strings: sceneStrings(),
              signal,
            });
            if (!text) throw new Error(t("error.sceneEmpty"));
            return text;
          } finally {
            await unload(sceneModel, chat.model);
          }
        };

        setPhase("describing");
        let description = await describe();

        if (scene.reviewDescription) {
          setPhase("reviewing");
          description = await reviewPrompt(description, describe, signal);
        }

        await render(description, description, signal);
      }),
    [
      baseUrl,
      chat.model,
      chat.systemPrompt,
      render,
      reviewPrompt,
      runImageJob,
      scene,
      sceneModel,
      sceneStrings,
      t,
      unload,
    ],
  );

  const enqueueSceneJob = (message: Message, generationId = newId()) => {
    const strings = sceneStrings();
    const emptyError = t("error.sceneEmpty");
    const chatId = chat.id;
    const chatModel = chat.model;
    const chatSystemPrompt = chat.systemPrompt;

    imageJobs.enqueue({
      chatId,
      messageId: message.id,
      messageCreatedAt: message.createdAt,
      generationId,
      label: t("queue.jobScene", { text: titleFrom(message.content) }),
      sharedGpu: image.unloadOllamaBeforeImage,
      describeError,
      run: async ({ signal, setPhase, setProgress, lane }) => {
        const describe = () =>
          lane("text", async () => {
            const upTo = (await messagesUpTo(chatId, message.id)) ?? removedMessage();
            try {
              const text = await describeScene({
                baseUrl,
                model: sceneModel,
                scene,
                chatSystemPrompt,
                upTo,
                strings,
                signal,
              });
              if (!text) throw new Error(emptyError);
              return text;
            } finally {
              await unloadModels(baseUrl, image.unloadOllamaBeforeImage, [sceneModel, chatModel]);
            }
          });

        let description = await describe();

        if (scene.reviewDescription) {
          setPhase("reviewing");
          description = await reviewPrompt(description, describe, signal);
        }

        await lane("image", () =>
          drawAndStore(imageForPrompt(), description, signal, setProgress, (images) =>
            saveGeneration(message.id, {
              id: generationId,
              prompt: description,
              images,
              createdAt: Date.now(),
            }),
          ),
        );
      },
    });
  };

  const enqueuePromptJob = (message: Message, generationId = newId()) => {
    const chatModel = chat.model;

    imageJobs.enqueue({
      chatId: chat.id,
      messageId: message.id,
      messageCreatedAt: message.createdAt,
      generationId,
      label: t("queue.jobImage", { text: titleFrom(message.content) }),
      sharedGpu: image.unloadOllamaBeforeImage,
      describeError,
      run: ({ signal, setProgress, lane }) =>
        lane("image", async () => {
          const current = (await db.messages.get(message.id)) ?? removedMessage();
          await unloadModels(baseUrl, image.unloadOllamaBeforeImage, [chatModel, scene.model]);
          await drawAndStore(image, current.content, signal, setProgress, (images) =>
            saveGeneration(message.id, {
              id: generationId,
              prompt: current.content,
              images,
              createdAt: Date.now(),
            }),
          );
        }),
    });
  };

  const handleSend = async (text: string) => {
    if (messages.length === 0) {
      await updateChat(chat.id, { title: titleFrom(text) });
    }
    const message = await addMessage(chat.id, "user", text);
    await run([...messages, message]);
  };

  const handleGenerateImage = async (text: string) => {
    if (messages.length === 0) {
      await updateChat(chat.id, { title: titleFrom(text) });
    }
    if (image.asyncGeneration) {
      pinnedRef.current = true;
      const message = await addMessage(chat.id, "assistant", text, {
        imageOnly: true,
        imageGenerations: [],
      });
      enqueuePromptJob(message);
      return;
    }
    await addMessage(chat.id, "user", text, { imagePrompt: true });
    await draw(text);
  };

  const cutFrom = async (createdAt: number) => {
    imageJobs.cancelWhere((job) => job.chatId === chat.id && job.messageCreatedAt >= createdAt);
    await deleteMessagesFrom(chat.id, createdAt);
  };

  const handleRegenerate = async (message: Message) => {
    const index = messages.findIndex((m) => m.id === message.id);
    if (index === -1) return;
    await cutFrom(message.createdAt);
    if (isImageAnswer(message)) {
      const previous = messages[index - 1];
      const prompt = message.content || (previous?.imagePrompt ? previous.content : "");
      if (prompt) await draw(prompt, message.content);
      return;
    }
    await run(messages.slice(0, index));
  };

  const handleGenerateScene = async (message: Message) => {
    const index = messages.findIndex((m) => m.id === message.id);
    if (index === -1) return;
    if (image.asyncGeneration) {
      enqueueSceneJob(message);
      return;
    }
    await describeAndDraw(messages.slice(0, index + 1));
  };

  const handleRegenerateImage = (message: Message, generationId?: string) => {
    if (isImageOnly(message)) enqueuePromptJob(message, generationId);
    else enqueueSceneJob(message, generationId);
  };

  const handleRemoveImage = async (message: Message, generationId: string) => {
    if (!window.confirm(t("chat.removeImageConfirm"))) return;
    imageJobs.cancelWhere((job) => job.generationId === generationId);
    await removeGeneration(message.id, generationId);
  };

  const handleRemoveOneImage = async (message: Message, index: number, generationId?: string) => {
    if (!window.confirm(t("chat.removeOneImageConfirm"))) return;
    const removed = await removeImage(message.id, index, generationId);
    if (removed === "generation") imageJobs.cancelWhere((job) => job.generationId === generationId);
    if (removed === "message") imageJobs.cancelWhere((job) => job.messageId === message.id);
  };

  const handleRevert = async (message: Message) => {
    const index = messages.findIndex((m) => m.id === message.id);
    const next = messages[index + 1];
    if (!next) return;

    const count = countAfter(messages, index);
    const confirmKey = count === 1 ? "chat.revertConfirmOne" : "chat.revertConfirmOther";
    if (!window.confirm(t(confirmKey, { count }))) return;

    await cutFrom(next.createdAt);
  };

  const handleResend = async () => {
    const last = messages[messages.length - 1];
    if (last?.imagePrompt) {
      await draw(last.content);
      return;
    }
    await run(messages);
  };

  const handleEdit = async (message: Message, content: string) => {
    await updateMessage(message.id, { content });
  };

  const handleDelete = async (message: Message) => {
    if (!window.confirm(t("chat.deleteConfirm"))) return;
    imageJobs.cancelWhere((job) => job.messageId === message.id);
    await deleteMessage(message.id);
  };

  const handleContinue = async () => {
    await run(messages, true);
  };

  const stop = () => abortRef.current?.abort();
  const busy = !!stream || phase !== null;
  const noModel = !chat.model;
  const placeholderRatio =
    image.backend === "forge"
      ? image.forge.params.width / image.forge.params.height
      : image.comfyui.width / image.comfyui.height;

  return (
    <ImageGallery images={chatImages(messages)}>
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <ChatHeader chat={chat} models={models} />

      <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-6">
        <div ref={contentRef} className="mx-auto flex max-w-3xl flex-col gap-6">
          {messages.length === 0 && !stream && (
            <div className="py-16 text-center text-sm text-zinc-600">
              <p>{t("chat.emptyTitle")}</p>
              <p className="mt-2">{t("chat.emptyHint")}</p>
            </div>
          )}

          {messages.map((message, index) => (
            <div key={message.id} data-message-id={message.id} className="rounded-xl transition-shadow duration-500">
            <MessageBubble
              message={message}
              onRegenerate={
                !busy && isLastAnswer(messages, index)
                  ? () => handleRegenerate(message)
                  : undefined
              }
              onResend={
                !busy && !noModel && isUnansweredQuestion(messages, index)
                  ? handleResend
                  : undefined
              }
              onRevert={
                !busy && message.role === "assistant" && countAfter(messages, index) > 0
                  ? () => handleRevert(message)
                  : undefined
              }
              onEdit={
                !busy && !isImageAnswer(message) && !isImageOnly(message)
                  ? (content: string) => handleEdit(message, content)
                  : undefined
              }
              onGenerateScene={
                !busy &&
                !!sceneModel &&
                message.role === "assistant" &&
                !isImageAnswer(message) &&
                !isImageOnly(message)
                  ? () => handleGenerateScene(message)
                  : undefined
              }
              jobs={chatJobs.filter((job) => job.messageId === message.id)}
              placeholderRatio={placeholderRatio}
              onRegenerateImage={
                image.asyncGeneration && message.role === "assistant" && !isImageAnswer(message)
                  ? (generationId) => handleRegenerateImage(message, generationId)
                  : undefined
              }
              onRemoveImage={(generationId) => handleRemoveImage(message, generationId)}
              onRemoveOneImage={(index, generationId) =>
                handleRemoveOneImage(message, index, generationId)
              }
              onDelete={
                !busy && message.role === "assistant"
                  ? () => handleDelete(message)
                  : undefined
              }
            />
            </div>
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

          {phase && (
            <div className="flex items-center gap-2 text-sm text-zinc-500">
              <Loader2 size={16} className="animate-spin" />
              {phase === "describing"
                ? t("chat.describingScene")
                : phase === "reviewing"
                  ? t("queue.reviewing")
                  : progress?.etaSeconds != null
                  ? t("chat.generatingImageEta", {
                      percent: progress.percent,
                      eta: formatEta(progress.etaSeconds),
                    })
                  : progress
                    ? t("chat.generatingImageProgress", { percent: progress.percent })
                    : t("chat.generatingImage")}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}
        </div>
      </div>

      {showJump && (
        <button
          type="button"
          onClick={jumpToLatest}
          aria-label={t("chat.scrollToLatest")}
          title={t("chat.scrollToLatest")}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-zinc-700 bg-zinc-900/90 p-2 text-zinc-300 shadow-lg transition hover:bg-zinc-800 hover:text-white"
        >
          <ChevronDown size={16} />
        </button>
      )}
      </div>

      <Composer
        disabled={noModel}
        streaming={busy}
        canContinue={messages.length > 0}
        onSend={handleSend}
        onGenerateImage={handleGenerateImage}
        onContinue={handleContinue}
        onStop={stop}
      />

      {pendingReview && <SceneReviewDialog key={pendingReview.id} request={pendingReview} />}
    </div>
    </ImageGallery>
  );
}
