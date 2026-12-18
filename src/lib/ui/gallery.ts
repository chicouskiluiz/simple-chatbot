import type { Message } from "../db/database";

export function chatImages(messages: readonly Message[]): Blob[] {
  return messages.flatMap((message) => [
    ...(message.images ?? []),
    ...(message.imageGenerations ?? []).flatMap((generation) => generation.images),
  ]);
}

export function stepIndex(index: number, delta: number, length: number): number {
  return Math.min(Math.max(index + delta, 0), length - 1);
}
