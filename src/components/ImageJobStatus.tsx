"use client";

import { Loader2 } from "lucide-react";
import { useT } from "@/lib/i18n/translate";
import { isPendingPhase, type ImageJob } from "@/lib/image/jobs";
import { formatEta } from "@/lib/ui/progress";

export function useJobText() {
  const t = useT();

  return (job: Pick<ImageJob, "phase" | "progress">) => {
    if (job.phase === "queued") return t("queue.queued");
    if (job.phase === "reviewing") return t("queue.reviewing");
    if (job.phase === "describing") return t("queue.describing");
    if (job.phase === "waiting") return t("queue.waiting");
    const { progress } = job;
    if (progress?.etaSeconds != null) {
      return t("chat.generatingImageEta", {
        percent: progress.percent,
        eta: formatEta(progress.etaSeconds),
      });
    }
    if (progress) return t("chat.generatingImageProgress", { percent: progress.percent });
    return t("chat.generatingImage");
  };
}

export function ImageJobStatus({ job, ratio }: { job: ImageJob; ratio: number }) {
  const jobText = useJobText();

  return (
    <div
      style={{ aspectRatio: ratio }}
      className="flex w-full max-w-md items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 text-sm text-zinc-500"
    >
      <Loader2 size={16} className={isPendingPhase(job.phase) ? "" : "animate-spin"} />
      {jobText(job)}
    </div>
  );
}
