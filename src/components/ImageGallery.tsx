"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/translate";
import { stepIndex } from "@/lib/ui/gallery";
import { ImageViewer } from "./ImageViewer";

const OpenImageContext = createContext<((blob: Blob) => void) | null>(null);

export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!blob) return;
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

  return url;
}

export function useOpenImage(): (blob: Blob) => void {
  const open = useContext(OpenImageContext);
  if (!open) throw new Error("useOpenImage must be used inside an ImageGallery");
  return open;
}

export function ImageGallery({ images, children }: { images: Blob[]; children: ReactNode }) {
  const t = useT();
  const [index, setIndex] = useState<number | null>(null);
  const current = index !== null && index < images.length ? index : null;
  const url = useBlobUrl(current !== null ? images[current] : undefined);

  const open = (blob: Blob) => {
    const found = images.indexOf(blob);
    if (found >= 0) setIndex(found);
  };

  return (
    <OpenImageContext.Provider value={open}>
      {children}
      {current !== null && url && (
        <ImageViewer
          key={current}
          url={url}
          alt={t("chat.imageAlt")}
          position={{ index: current, total: images.length }}
          onStep={(delta) => setIndex(stepIndex(current, delta, images.length))}
          onClose={() => setIndex(null)}
        />
      )}
    </OpenImageContext.Provider>
  );
}
