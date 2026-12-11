"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/translate";
import { ImageViewer } from "./ImageViewer";

function BlobImage({ blob }: { blob: Blob }) {
  const t = useT();
  const [url, setUrl] = useState<string>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled) setUrl(reader.result as string);
    };
    reader.readAsDataURL(blob);
    return () => {
      cancelled = true;
      reader.abort();
    };
  }, [blob]);

  if (!url) return <div className="aspect-square w-full max-w-md animate-pulse rounded-xl bg-zinc-900" />;

  return (
    <div className="group relative w-fit max-w-md">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("chat.imageOpen")}
        title={t("chat.imageOpen")}
        className="block cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-zinc-500"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={t("chat.imageAlt")} className="rounded-xl border border-zinc-800" />
      </button>
      {open && <ImageViewer url={url} alt={t("chat.imageAlt")} onClose={() => setOpen(false)} />}
      <a
        href={url}
        download="image.png"
        title={t("chat.imageDownload")}
        aria-label={t("chat.imageDownload")}
        className="absolute top-2 right-2 rounded-lg bg-zinc-950/70 p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:text-white focus-visible:opacity-100"
      >
        <Download size={15} />
      </a>
    </div>
  );
}

export function MessageImages({ images }: { images: Blob[] }) {
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((blob, i) => (
        <BlobImage key={i} blob={blob} />
      ))}
    </div>
  );
}
