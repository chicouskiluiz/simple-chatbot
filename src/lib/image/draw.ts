import type { ImageSettings } from "../settings/imageSettings";
import { createProgressTracker, type ProgressReport } from "../ui/progress";
import { createImageBackend } from "./backend";

export async function drawAndStore(
  image: ImageSettings,
  prompt: string,
  signal: AbortSignal,
  onProgress: (report: ProgressReport) => void,
  store: (images: Blob[]) => Promise<void>,
) {
  const backend = createImageBackend(image);
  const track = createProgressTracker();
  const images = await backend.generate(prompt, {
    signal,
    onProgress: ({ value, max }) => onProgress(track(value, max, Date.now())),
  });
  await store(images);

  if (backend.unloadAfterImage) {
    try {
      await backend.unload();
    } catch {}
  }
}
