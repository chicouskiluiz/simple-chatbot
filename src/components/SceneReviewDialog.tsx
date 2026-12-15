"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useDescribeError } from "@/lib/i18n/errors";
import { useT } from "@/lib/i18n/translate";
import { sceneReviews, type ReviewRequest } from "@/lib/image/review";

export function SceneReviewDialog({ request }: { request: ReviewRequest }) {
  const t = useT();
  const describeError = useDescribeError();
  const [text, setText] = useState(request.prompt);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const regenerate = async () => {
    setRegenerating(true);
    setError(null);
    try {
      setText(await request.regenerate());
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(describeError(e));
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="border-b border-zinc-800 px-5 py-4">
          <h2 className="text-lg font-semibold">{t("review.title")}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{t("review.hint")}</p>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={regenerating}
            rows={10}
            className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 outline-none focus:border-zinc-500 disabled:opacity-60"
          />
          {regenerating && (
            <div className="flex items-center gap-2 text-sm text-zinc-500">
              <Loader2 size={16} className="animate-spin" />
              {t("review.regenerating")}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-zinc-800 px-5 py-4">
          <button
            type="button"
            onClick={regenerate}
            disabled={regenerating}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            {t("review.regenerate")}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => sceneReviews.cancel(request.id)}
              className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:text-zinc-200"
            >
              {t("review.cancel")}
            </button>
            <button
              type="button"
              onClick={() => sceneReviews.approve(request.id, text)}
              disabled={regenerating || !text.trim()}
              className="rounded-lg bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white disabled:opacity-50"
            >
              {t("review.approve")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
