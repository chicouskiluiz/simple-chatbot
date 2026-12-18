"use client";

import { Download, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n/translate";
import { useBlobUrl, useOpenImage } from "./ImageGallery";

const OVERLAY_BUTTON_CLASS =
  "rounded-lg bg-zinc-950/70 p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100";

function BlobImage({ blob, onRemove }: { blob: Blob; onRemove?: () => void }) {
  const t = useT();
  const url = useBlobUrl(blob);
  const openImage = useOpenImage();

  if (!url) return <div className="aspect-square w-full max-w-md animate-pulse rounded-xl bg-zinc-900" />;

  return (
    <div className="group relative w-fit max-w-md">
      <button
        type="button"
        onClick={() => openImage(blob)}
        aria-label={t("chat.imageOpen")}
        title={t("chat.imageOpen")}
        className="block cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-zinc-500"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={t("chat.imageAlt")} className="rounded-xl border border-zinc-800" />
      </button>
      <div className="absolute top-2 right-2 flex gap-1">
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            title={t("chat.removeOneImage")}
            aria-label={t("chat.removeOneImage")}
            className={`${OVERLAY_BUTTON_CLASS} hover:text-red-400`}
          >
            <Trash2 size={15} />
          </button>
        )}
        <a
          href={url}
          download="image.png"
          title={t("chat.imageDownload")}
          aria-label={t("chat.imageDownload")}
          className={`${OVERLAY_BUTTON_CLASS} hover:text-white`}
        >
          <Download size={15} />
        </a>
      </div>
    </div>
  );
}

interface MessageImagesProps {
  images: Blob[];
  onRemove?: (index: number) => void;
}

export function MessageImages({ images, onRemove }: MessageImagesProps) {
  const removable = onRemove && images.length > 1;

  return (
    <div className="flex flex-wrap gap-3">
      {images.map((blob, i) => (
        <BlobImage key={i} blob={blob} onRemove={removable ? () => onRemove(i) : undefined} />
      ))}
    </div>
  );
}
