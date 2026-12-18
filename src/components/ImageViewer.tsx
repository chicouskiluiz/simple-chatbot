"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/translate";
import { FIT_VIEW, panBy, wheelFactor, zoomAt, type View } from "@/lib/ui/zoom";

interface ImageViewerProps {
  url: string;
  alt: string;
  position?: { index: number; total: number };
  onStep?: (delta: number) => void;
  onClose: () => void;
}

const NAV_CLASS =
  "absolute top-1/2 -translate-y-1/2 rounded-lg bg-zinc-900/80 p-2 text-zinc-300 transition hover:text-white disabled:opacity-30 disabled:hover:text-zinc-300";

export function ImageViewer({ url, alt, position, onStep, onClose }: ImageViewerProps) {
  const t = useT();
  const [view, setView] = useState<View>(FIT_VIEW);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onStep?.(-1);
      if (e.key === "ArrowRight") onStep?.(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  const navigable = !!onStep && !!position && position.total > 1;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left - rect.width / 2;
      const py = e.clientY - rect.top - rect.height / 2;
      setView((current) => zoomAt(current, wheelFactor(e.deltaY, e.deltaMode), px, py));
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    setView((current) => panBy(current, dx, dy));
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/90">
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onDoubleClick={() => setView(FIT_VIEW)}
        className={`h-full w-full touch-none select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          draggable={false}
          className="h-full w-full object-contain"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        />
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label={t("viewer.close")}
        title={t("viewer.close")}
        className="absolute top-4 right-4 rounded-lg bg-zinc-900/80 p-2 text-zinc-300 transition hover:text-white"
      >
        <X size={18} />
      </button>

      {navigable && (
        <>
          <p className="pointer-events-none absolute top-4 left-4 rounded-lg bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300">
            {t("viewer.position", { index: position.index + 1, total: position.total })}
          </p>
          <button
            type="button"
            onClick={() => onStep(-1)}
            disabled={position.index === 0}
            aria-label={t("viewer.previous")}
            title={t("viewer.previous")}
            className={`${NAV_CLASS} left-4`}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onStep(1)}
            disabled={position.index === position.total - 1}
            aria-label={t("viewer.next")}
            title={t("viewer.next")}
            className={`${NAV_CLASS} right-4`}
          >
            <ChevronRight size={18} />
          </button>
        </>
      )}

      <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-xs text-zinc-500">
        {navigable ? `${t("viewer.hint")} · ${t("viewer.hintNavigate")}` : t("viewer.hint")}
      </p>
    </div>,
    document.body,
  );
}
