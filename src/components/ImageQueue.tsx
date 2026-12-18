"use client";

import { AlertCircle, CheckCircle2, ListTodo, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/translate";
import { imageJobs, isPendingPhase, useImageJobs } from "@/lib/image/jobs";
import { jumpToMessage } from "@/lib/ui/jumpToMessage";
import { useJobText } from "./ImageJobStatus";

const ICON_BUTTON_CLASS =
  "rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 focus-visible:text-zinc-200 focus-visible:outline-none";

export function ImageQueue({ chatId }: { chatId: string }) {
  const t = useT();
  const jobText = useJobText();
  const snapshot = useImageJobs();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const jobs = snapshot.jobs.filter((job) => job.chatId === chatId);
  const notices = snapshot.notices.filter((notice) => notice.chatId === chatId);
  const hasFailure = notices.some((notice) => notice.status === "error");

  const goTo = (messageId: string) => {
    if (jumpToMessage(messageId)) setOpen(false);
  };

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("queue.title")}
        title={t("queue.title")}
        className="relative flex items-center gap-1 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-200"
      >
        <ListTodo size={16} />
        {jobs.length > 0 && <span className="text-xs tabular-nums">{jobs.length}</span>}
        {notices.length > 0 && (
          <span
            className={`absolute top-0.5 right-0.5 h-2 w-2 rounded-full ${hasFailure ? "bg-red-500" : "bg-emerald-500"}`}
          />
        )}
      </button>

      {open && (
        <div className="absolute top-full left-0 z-20 mt-2 w-80 rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-xl">
          <h2 className="mb-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
            {t("queue.title")}
          </h2>

          {jobs.length === 0 && notices.length === 0 && (
            <p className="text-sm text-zinc-500">{t("queue.empty")}</p>
          )}

          <ul className="flex flex-col gap-2">
            {jobs.map((job) => (
              <li key={job.id} className="flex items-start gap-2 text-sm">
                <Loader2
                  size={14}
                  className={`mt-0.5 shrink-0 text-zinc-500 ${isPendingPhase(job.phase) ? "" : "animate-spin"}`}
                />
                <button
                  type="button"
                  onClick={() => goTo(job.messageId)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-zinc-200">{job.label}</p>
                  <p className="text-xs text-zinc-500">{jobText(job)}</p>
                </button>
                <button
                  type="button"
                  onClick={() => imageJobs.cancel(job.id)}
                  aria-label={t("queue.remove")}
                  title={t("queue.remove")}
                  className={ICON_BUTTON_CLASS}
                >
                  <X size={14} />
                </button>
              </li>
            ))}

            {notices.map((notice) => (
              <li key={notice.id} className="flex items-start gap-2 text-sm">
                {notice.status === "done" ? (
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
                )}
                <button
                  type="button"
                  onClick={() => goTo(notice.messageId)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-zinc-200">{notice.label}</p>
                  <p
                    className={`text-xs ${notice.status === "done" ? "text-zinc-500" : "text-red-300"}`}
                  >
                    {notice.status === "done"
                      ? t("queue.done")
                      : t("queue.failed", { error: notice.error ?? "" })}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => imageJobs.dismissNotice(notice.id)}
                  aria-label={t("queue.dismiss")}
                  title={t("queue.dismiss")}
                  className={ICON_BUTTON_CLASS}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>

          {notices.length > 1 && (
            <button
              type="button"
              onClick={() => imageJobs.clearNotices(chatId)}
              className="mt-3 text-xs text-zinc-500 transition hover:text-zinc-200"
            >
              {t("queue.clear")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
