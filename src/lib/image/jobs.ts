import { useSyncExternalStore } from "react";
import { newId } from "../storage/uuid";
import type { ProgressReport } from "../ui/progress";

export type JobPhase = "queued" | "describing" | "reviewing" | "waiting" | "drawing";

export type Lane = "text" | "image";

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
  lane<T>(lane: Lane, task: () => Promise<T>): Promise<T>;
}

export interface JobSpec {
  chatId: string;
  messageId: string;
  messageCreatedAt: number;
  generationId: string;
  label: string;
  sharedGpu: boolean;
  describeError(error: unknown): string;
  run(context: JobContext): Promise<void>;
}

export interface JobQueueOptions {
  lookahead?: number;
}

interface Entry {
  id: string;
  spec: JobSpec;
  controller: AbortController;
  cancelled: boolean;
  phase: JobPhase;
  described: boolean;
  holds: Set<Lane>;
}

interface Waiter {
  entry: Entry;
  lanes: Lane[];
  firstDescription: boolean;
  grant(): void;
}

const EMPTY: JobsSnapshot = { jobs: [], notices: [] };

export function isPendingPhase(phase: JobPhase): boolean {
  return phase === "queued" || phase === "waiting";
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function abortError(): DOMException {
  return new DOMException("job cancelled", "AbortError");
}

export function createJobQueue({ lookahead = 1 }: JobQueueOptions = {}) {
  let snapshot: JobsSnapshot = EMPTY;
  let chatStreaming = false;
  let waiters: Waiter[] = [];
  const holders = new Map<Lane, Entry>();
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

  const setPhase = (entry: Entry, phase: JobPhase) => {
    entry.phase = phase;
    patchJob(entry.id, { phase });
    schedule();
  };

  const dropJob = (id: string) => {
    if (!snapshot.jobs.some((job) => job.id === id)) return;
    emit({ ...snapshot, jobs: snapshot.jobs.filter((job) => job.id !== id) });
  };

  const addNotice = (notice: JobNotice) => emit({ ...snapshot, notices: [...snapshot.notices, notice] });

  const describedAhead = () =>
    [...entries.values()].filter(
      (entry) =>
        !entry.cancelled && entry.described && !entry.holds.has("image") && entry.phase !== "reviewing",
    ).length;

  const schedule = () => {
    const reserved = new Set<Lane>();
    for (const waiter of [...waiters]) {
      const allowed = !waiter.firstDescription || describedAhead() < lookahead;
      if (!allowed) continue;
      const free = waiter.lanes.every((lane) => !holders.has(lane) && !reserved.has(lane));
      if (free) {
        waiters = waiters.filter((other) => other !== waiter);
        waiter.lanes.forEach((lane) => {
          holders.set(lane, waiter.entry);
          waiter.entry.holds.add(lane);
        });
        waiter.grant();
      } else {
        waiter.lanes.forEach((lane) => reserved.add(lane));
      }
    }
  };

  const acquire = (entry: Entry, lanes: Lane[], firstDescription: boolean) => {
    const { signal } = entry.controller;
    if (signal.aborted) return Promise.reject(abortError());

    return new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        waiters = waiters.filter((other) => other !== waiter);
        reject(abortError());
        schedule();
      };
      const waiter: Waiter = {
        entry,
        lanes,
        firstDescription,
        grant: () => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        },
      };
      signal.addEventListener("abort", onAbort, { once: true });
      waiters.push(waiter);
      schedule();
    });
  };

  const release = (entry: Entry, lanes: Iterable<Lane>) => {
    for (const lane of [...lanes]) {
      if (holders.get(lane) === entry) holders.delete(lane);
      entry.holds.delete(lane);
    }
    schedule();
  };

  const runInLane = async <T>(entry: Entry, lane: Lane, task: () => Promise<T>): Promise<T> => {
    const active: JobPhase = lane === "text" ? "describing" : "drawing";
    const reviewing = entry.phase === "reviewing";
    const restore = () => {
      if (reviewing) setPhase(entry, "reviewing");
    };

    if (entry.holds.has(lane)) {
      setPhase(entry, active);
      try {
        return await task();
      } finally {
        restore();
      }
    }

    if (lane === "image" && entry.described) setPhase(entry, "waiting");
    await acquire(entry, [lane], lane === "text" && !entry.described);
    setPhase(entry, active);
    try {
      return await task();
    } finally {
      if (lane === "text") entry.described = true;
      restore();
      release(entry, [lane]);
    }
  };

  const execute = async (entry: Entry) => {
    const { id, spec, controller } = entry;

    try {
      if (spec.sharedGpu) await acquire(entry, ["text", "image"], false);
      await spec.run({
        signal: controller.signal,
        setPhase: (phase) => setPhase(entry, phase),
        setProgress: (progress) => patchJob(id, { progress }),
        lane: (lane, task) => runInLane(entry, lane, task),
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
      entries.delete(id);
      dropJob(id);
      release(entry, entry.holds);
    }
  };

  const cancel = (id: string) => {
    const entry = entries.get(id);
    if (!entry || entry.cancelled) return;
    entry.cancelled = true;
    entry.controller.abort();
    dropJob(id);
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
      const entry: Entry = {
        id,
        spec,
        controller: new AbortController(),
        cancelled: false,
        phase: "queued",
        described: false,
        holds: new Set(),
      };
      entries.set(id, entry);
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
      void execute(entry);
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
