"use client";

import {
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  SendHorizontal,
  Trash2,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Message } from "@/lib/db/database";
import { useT } from "@/lib/i18n/translate";
import { isImageAnswer, isImageOnly } from "@/lib/chat/messages";
import type { ImageJob } from "@/lib/image/jobs";
import { Collapsible } from "./Collapsible";
import { ImageJobStatus } from "./ImageJobStatus";
import { MessageEditor } from "./MessageEditor";
import { MessageImages } from "./MessageImages";
import { MessageStats } from "./MessageStats";

interface MessageBubbleProps {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
  onResend?: () => void;
  onRevert?: () => void;
  onEdit?: (content: string) => void;
  onGenerateScene?: () => void;
  onDelete?: () => void;
  jobs?: ImageJob[];
  placeholderRatio?: number;
  onRegenerateImage?: (generationId?: string) => void;
  onRemoveImage?: (generationId: string) => void;
  onRemoveOneImage?: (index: number, generationId?: string) => void;
}

const ACTION_CLASS =
  "rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 focus-visible:text-zinc-200 focus-visible:outline-none";

const ICON_SIZE = 15;

export function MessageBubble({
  message,
  streaming,
  onRegenerate,
  onResend,
  onRevert,
  onEdit,
  onGenerateScene,
  onDelete,
  jobs = [],
  placeholderRatio = 1,
  onRegenerateImage,
  onRemoveImage,
  onRemoveOneImage,
}: MessageBubbleProps) {
  const t = useT();
  const [editing, setEditing] = useState(false);

  const editLabel = message.role === "user" ? t("chat.editQuestion") : t("chat.edit");

  const submitEdit = (content: string) => {
    if (content !== message.content) onEdit?.(content);
    setEditing(false);
  };

  const editButton = onEdit && (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={editLabel}
      title={editLabel}
      className={ACTION_CLASS}
    >
      <Pencil size={ICON_SIZE} />
    </button>
  );

  if (message.role === "user") {
    if (editing) {
      return (
        <MessageEditor
          content={message.content}
          label={editLabel}
          onSubmit={submitEdit}
          onCancel={() => setEditing(false)}
        />
      );
    }

    return (
      <div className="flex flex-col items-end gap-1.5">
        <div className="max-w-[75%] rounded-2xl rounded-br-md bg-zinc-800 px-4 py-2.5 text-zinc-100 whitespace-pre-wrap">
          {message.content}
        </div>
        {(onResend || onEdit) && (
          <div className="flex items-center gap-1">
            {onResend && (
              <button
                type="button"
                onClick={onResend}
                aria-label={t("chat.resend")}
                title={t("chat.resend")}
                className={ACTION_CLASS}
              >
                <SendHorizontal size={ICON_SIZE} />
              </button>
            )}
            {editButton}
          </div>
        )}
      </div>
    );
  }

  const generations = message.imageGenerations ?? [];
  const imageOnly = isImageOnly(message);
  const newJobs = jobs.filter((job) => !generations.some((g) => g.id === job.generationId));
  const orphan = imageOnly && generations.length === 0 && jobs.length === 0;

  const showActions =
    !editing &&
    (onRegenerate || onEdit || onRevert || onGenerateScene || onDelete || message.stats);

  return (
    <div className="flex flex-col gap-2">
      {message.thinking && (
        <Collapsible label={t("chat.thinking")}>{message.thinking}</Collapsible>
      )}

      {message.images && message.images.length > 0 && (
        <MessageImages
          images={message.images}
          onRemove={onRemoveOneImage && ((index) => onRemoveOneImage(index))}
        />
      )}

      {generations.map((generation) => {
        const job = jobs.find((j) => j.generationId === generation.id);
        return (
          <div key={generation.id} className="flex flex-col gap-2">
            <MessageImages
              images={generation.images}
              onRemove={onRemoveOneImage && ((index) => onRemoveOneImage(index, generation.id))}
            />
            {generation.prompt && (
              <Collapsible label={t("chat.sceneDescription")}>{generation.prompt}</Collapsible>
            )}
            {job ? (
              <ImageJobStatus job={job} ratio={placeholderRatio} />
            ) : (
              <div className="flex items-center gap-1">
                {onRegenerateImage && (
                  <button
                    type="button"
                    onClick={() => onRegenerateImage(generation.id)}
                    aria-label={t("chat.regenerateImage")}
                    title={t("chat.regenerateImage")}
                    className={ACTION_CLASS}
                  >
                    <RotateCcw size={ICON_SIZE} />
                  </button>
                )}
                {onRemoveImage && (
                  <button
                    type="button"
                    onClick={() => onRemoveImage(generation.id)}
                    aria-label={t("chat.removeImage")}
                    title={t("chat.removeImage")}
                    className={`${ACTION_CLASS} hover:text-red-400`}
                  >
                    <Trash2 size={ICON_SIZE} />
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {newJobs.map((job) => (
        <ImageJobStatus key={job.id} job={job} ratio={placeholderRatio} />
      ))}

      {orphan && (
        <div className="flex flex-col gap-2">
          <Collapsible label={t("chat.sceneDescription")}>{message.content}</Collapsible>
          {onRegenerateImage && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onRegenerateImage()}
                aria-label={t("chat.regenerateImage")}
                title={t("chat.regenerateImage")}
                className={ACTION_CLASS}
              >
                <RotateCcw size={ICON_SIZE} />
              </button>
            </div>
          )}
        </div>
      )}

      {imageOnly ? null : isImageAnswer(message) ? (
        message.content && (
          <Collapsible label={t("chat.sceneDescription")}>{message.content}</Collapsible>
        )
      ) : editing ? (
        <MessageEditor
          content={message.content}
          label={editLabel}
          onSubmit={submitEdit}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="prose-chat max-w-none text-zinc-100">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          {streaming && (
            <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-zinc-400" />
          )}
        </div>
      )}

      {showActions && (
        <div className="flex items-center gap-1">
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label={t("chat.regenerate")}
              title={t("chat.regenerate")}
              className={ACTION_CLASS}
            >
              <RotateCcw size={ICON_SIZE} />
            </button>
          )}
          {editButton}
          {onRevert && (
            <button
              type="button"
              onClick={onRevert}
              aria-label={t("chat.revert")}
              title={t("chat.revert")}
              className={ACTION_CLASS}
            >
              <Undo2 size={ICON_SIZE} />
            </button>
          )}
          {onGenerateScene && (
            <button
              type="button"
              onClick={onGenerateScene}
              aria-label={t("chat.generateScene")}
              title={t("chat.generateScene")}
              className={ACTION_CLASS}
            >
              <ImageIcon size={ICON_SIZE} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={t("chat.delete")}
              title={t("chat.delete")}
              className={`${ACTION_CLASS} hover:text-red-400`}
            >
              <Trash2 size={ICON_SIZE} />
            </button>
          )}
          {message.stats && <MessageStats stats={message.stats} />}
        </div>
      )}
    </div>
  );
}
