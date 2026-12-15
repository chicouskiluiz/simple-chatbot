import { useSyncExternalStore } from "react";
import { newId } from "../storage/uuid";
import type { ProgressReport } from "../ui/progress";

export type JobPhase = "queued" | "describing" | "reviewing" | "drawing";

export interface ImageJob {
  id: string;
  chatId: string;
  messageId: string;
  messageCreatedAt: number;
  generationId: string;
  label: string;
  phase: JobPhase;
  progress: ProgressReport | null;
}

export interface JobNotice {
  id: string;
  chatId: string;
  messageId: string;
  label: string;
  status: "done" | "error";
  error?: string;
}

export interface JobsSnapshot {
  jobs: readonly ImageJob[];
  notices: readonly JobNotice[];
}

export interface JobContext {
  signal: AbortSignal;
  setPhase(phase: Exclude<JobPhase, "queued">): void;
  setProgress(progress: ProgressReport | null): void;
}

export interface JobSpec {
  chatId: string;
  messageId: string;
  messageCreatedAt: number;
  generationId: string;
  label: string;
  describeError(error: unknown): string;
  run(context: JobContext): Promise<void>;
}

interface Entry {
  spec: JobSpec;
  controller: AbortController;
  started: boolean;
  cancelled: boolean;
}

const EMPTY: JobsSnapshot = { jobs: [], notices: [] };

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function createJobQueue() {
  let snapshot: JobsSnapshot = EMPTY;
  let running = false;
  let chatStreaming = false;
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();

  const emit = (next: JobsSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  const patchJob = (id: string, patch: Partial<ImageJob>) => {
    if (!snapshot.jobs.some((job) => job.id === id)) return;
    emit({ ...snapshot, jobs: snapshot.jobs.map((job) => (job.id === id ? { ...job, ...patch } : job)) });
  };

  const dropJob = (id: string) => {
    if (!snapshot.jobs.some((job) => job.id === id)) return;
    emit({ ...snapshot, jobs: snapshot.jobs.filter((job) => job.id !== id) });
  };

  const addNotice = (notice: JobNotice) => emit({ ...snapshot, notices: [...snapshot.notices, notice] });

  const execute = async (id: string, entry: Entry) => {
    entry.started = true;
    const { spec, controller } = entry;

    try {
      await spec.run({
        signal: controller.signal,
        setPhase: (phase) => patchJob(id, { phase }),
        setProgress: (progress) => patchJob(id, { progress }),
      });
      if (!entry.cancelled) {
        addNotice({ id, chatId: spec.chatId, messageId: spec.messageId, label: spec.label, status: "done" });
      }
    } catch (error) {
      if (!entry.cancelled && !isAbort(error)) {
        addNotice({
          id,
          chatId: spec.chatId,
          messageId: spec.messageId,
          label: spec.label,
          status: "error",
          error: spec.describeError(error),
        });
      }
    } finally {
      dropJob(id);
      entries.delete(id);
    }
  };

  const pump = async () => {
    if (running) return;
    running = true;
    try {
      for (;;) {
        const next = snapshot.jobs.find((job) => entries.get(job.id)?.started === false);
        if (!next) break;
        await execute(next.id, entries.get(next.id)!);
      }
    } finally {
      running = false;
    }
  };

  const cancel = (id: string) => {
    const entry = entries.get(id);
    if (!entry || entry.cancelled) return;
    entry.cancelled = true;
    entry.controller.abort();
    dropJob(id);
    if (!entry.started) entries.delete(id);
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

    enqueue(spec: JobSpec): string {
      const id = newId();
      entries.set(id, { spec, controller: new AbortController(), started: false, cancelled: false });
      emit({
        ...snapshot,
        jobs: [
          ...snapshot.jobs,
          {
            id,
            chatId: spec.chatId,
            messageId: spec.messageId,
            messageCreatedAt: spec.messageCreatedAt,
            generationId: spec.generationId,
            label: spec.label,
            phase: "queued",
            progress: null,
          },
        ],
      });
      void pump();
      return id;
    },

    cancel,

    cancelWhere(predicate: (job: ImageJob) => boolean) {
      snapshot.jobs.filter(predicate).forEach((job) => cancel(job.id));
    },

    dismissNotice(id: string) {
      emit({ ...snapshot, notices: snapshot.notices.filter((notice) => notice.id !== id) });
    },

    clearNotices(chatId: string) {
      emit({ ...snapshot, notices: snapshot.notices.filter((notice) => notice.chatId !== chatId) });
    },

    setChatStreaming(value: boolean) {
      chatStreaming = value;
    },

    isChatStreaming: () => chatStreaming,
  };
}

export const imageJobs = createJobQueue();

export function useImageJobs(): JobsSnapshot {
  return useSyncExternalStore(imageJobs.subscribe, imageJobs.getSnapshot, imageJobs.getServerSnapshot);
}
