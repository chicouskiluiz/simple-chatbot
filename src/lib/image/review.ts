import { useSyncExternalStore } from "react";
import { newId } from "../storage/uuid";

export interface ReviewRequest {
  id: string;
  chatId: string;
  prompt: string;
  regenerate(): Promise<string>;
}

export interface ReviewSnapshot {
  requests: readonly ReviewRequest[];
}

export interface ReviewInput {
  chatId: string;
  prompt: string;
  signal: AbortSignal;
  regenerate(): Promise<string>;
}

const EMPTY: ReviewSnapshot = { requests: [] };

function abortError(): DOMException {
  return new DOMException("review cancelled", "AbortError");
}

export function createReviewQueue() {
  let snapshot: ReviewSnapshot = EMPTY;
  const settlers = new Map<string, { approve(text: string): void; cancel(): void }>();
  const listeners = new Set<() => void>();

  const emit = (next: ReviewSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  const remove = (id: string) => {
    settlers.delete(id);
    emit({ requests: snapshot.requests.filter((request) => request.id !== id) });
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => EMPTY,

    request({ chatId, prompt, signal, regenerate }: ReviewInput): Promise<string> {
      if (signal.aborted) return Promise.reject(abortError());

      return new Promise((resolve, reject) => {
        const id = newId();
        const onAbort = () => {
          if (!settlers.has(id)) return;
          remove(id);
          reject(abortError());
        };

        settlers.set(id, {
          approve: (text) => {
            signal.removeEventListener("abort", onAbort);
            remove(id);
            resolve(text);
          },
          cancel: onAbort,
        });
        signal.addEventListener("abort", onAbort, { once: true });
        emit({ requests: [...snapshot.requests, { id, chatId, prompt, regenerate }] });
      });
    },

    approve(id: string, text: string) {
      settlers.get(id)?.approve(text);
    },

    cancel(id: string) {
      settlers.get(id)?.cancel();
    },
  };
}

export const sceneReviews = createReviewQueue();

export function useSceneReviews(): ReviewSnapshot {
  return useSyncExternalStore(
    sceneReviews.subscribe,
    sceneReviews.getSnapshot,
    sceneReviews.getServerSnapshot,
  );
}
