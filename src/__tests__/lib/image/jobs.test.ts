import { describe, expect, it } from "vitest";
import { createJobQueue, type JobContext, type JobSpec } from "@/lib/image/jobs";

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function spec(run: (context: JobContext) => Promise<void>, overrides: Partial<JobSpec> = {}): JobSpec {
  return {
    chatId: "c1",
    messageId: "m1",
    messageCreatedAt: 10,
    generationId: "g1",
    label: "job",
    sharedGpu: true,
    describeError: (error) => (error instanceof Error ? error.message : "?"),
    run,
    ...overrides,
  };
}

describe("createJobQueue", () => {
  it("runs one job at a time, in the order they were queued", async () => {
    const queue = createJobQueue();
    const first = deferred();
    const order: string[] = [];

    queue.enqueue(spec(async () => { order.push("first:start"); await first.promise; order.push("first:end"); }));
    queue.enqueue(spec(async () => { order.push("second"); }));
    await tick();

    expect(order).toEqual(["first:start"]);
    expect(queue.getSnapshot().jobs.map((j) => j.phase)).toEqual(["queued", "queued"]);

    first.resolve();
    await tick();

    expect(order).toEqual(["first:start", "first:end", "second"]);
    expect(queue.getSnapshot().jobs).toEqual([]);
  });

  it("reports the phase and the progress the job sets", async () => {
    const queue = createJobQueue();
    const gate = deferred();

    queue.enqueue(
      spec(async ({ setPhase, setProgress }) => {
        setPhase("drawing");
        setProgress({ percent: 40, etaSeconds: 3 });
        await gate.promise;
      }),
    );
    await tick();

    const [job] = queue.getSnapshot().jobs;
    expect(job.phase).toBe("drawing");
    expect(job.progress).toEqual({ percent: 40, etaSeconds: 3 });
    gate.resolve();
  });

  it("never starts a queued job that was cancelled", async () => {
    const queue = createJobQueue();
    const first = deferred();
    let ran = false;

    queue.enqueue(spec(() => first.promise));
    const second = queue.enqueue(spec(async () => { ran = true; }));
    queue.cancel(second);
    first.resolve();
    await tick();

    expect(ran).toBe(false);
    expect(queue.getSnapshot().jobs).toEqual([]);
    expect(queue.getSnapshot().notices.map((n) => n.status)).toEqual(["done"]);
  });

  it("aborts a running job, removes it at once and leaves no notice", async () => {
    const queue = createJobQueue();
    let signal!: AbortSignal;
    const started = deferred();

    const id = queue.enqueue(
      spec(
        (context) =>
          new Promise<void>((_, reject) => {
            signal = context.signal;
            started.resolve();
            context.signal.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      ),
    );
    await started.promise;

    queue.cancel(id);

    expect(signal.aborted).toBe(true);
    expect(queue.getSnapshot().jobs).toEqual([]);
    await tick();
    expect(queue.getSnapshot().notices).toEqual([]);
  });

  it("waits for a cancelled running job to stop before starting the next", async () => {
    const queue = createJobQueue();
    const release = deferred();
    const started = deferred();
    const order: string[] = [];

    const first = queue.enqueue(
      spec(async () => {
        started.resolve();
        await release.promise;
        order.push("first:stopped");
      }),
    );
    queue.enqueue(spec(async () => { order.push("second"); }));
    await started.promise;

    queue.cancel(first);
    await tick();
    expect(order).toEqual([]);

    release.resolve();
    await tick();
    expect(order).toEqual(["first:stopped", "second"]);
  });

  it("leaves a notice when a job finishes and when it fails", async () => {
    const queue = createJobQueue();

    queue.enqueue(spec(async () => {}, { label: "ok" }));
    queue.enqueue(spec(async () => { throw new Error("boom"); }, { label: "bad" }));
    await tick();

    const notices = queue.getSnapshot().notices;
    expect(notices.map((n) => [n.label, n.status, n.error])).toEqual([
      ["ok", "done", undefined],
      ["bad", "error", "boom"],
    ]);
  });

  it("treats an abort thrown by the job itself as a cancellation", async () => {
    const queue = createJobQueue();

    queue.enqueue(spec(async () => { throw new DOMException("gone", "AbortError"); }));
    await tick();

    expect(queue.getSnapshot().notices).toEqual([]);
  });

  it("keeps going after a job fails", async () => {
    const queue = createJobQueue();
    let ran = false;

    queue.enqueue(spec(async () => { throw new Error("boom"); }));
    queue.enqueue(spec(async () => { ran = true; }));
    await tick();

    expect(ran).toBe(true);
  });

  it("cancels every job matching a predicate and dismisses notices", async () => {
    const queue = createJobQueue();
    const gate = deferred();

    queue.enqueue(spec(() => gate.promise, { chatId: "a" }));
    queue.enqueue(spec(async () => {}, { chatId: "a" }));
    queue.enqueue(spec(async () => {}, { chatId: "b" }));
    await tick();

    queue.cancelWhere((job) => job.chatId === "a");
    expect(queue.getSnapshot().jobs.map((j) => j.chatId)).toEqual(["b"]);

    gate.resolve();
    await tick();

    const [notice] = queue.getSnapshot().notices;
    queue.dismissNotice(notice.id);
    expect(queue.getSnapshot().notices).toEqual([]);
  });

  it("clears the notices of one chat only", async () => {
    const queue = createJobQueue();

    queue.enqueue(spec(async () => {}, { chatId: "a" }));
    queue.enqueue(spec(async () => {}, { chatId: "b" }));
    await tick();

    queue.clearNotices("a");

    expect(queue.getSnapshot().notices.map((n) => n.chatId)).toEqual(["b"]);
  });

  it("notifies subscribers and keeps the snapshot stable between changes", async () => {
    const queue = createJobQueue();
    let calls = 0;
    queue.subscribe(() => { calls += 1; });

    const before = queue.getSnapshot();
    expect(queue.getSnapshot()).toBe(before);

    queue.enqueue(spec(async () => {}));
    await tick();

    expect(calls).toBeGreaterThan(0);
    expect(queue.getSnapshot()).not.toBe(before);
  });

  it("tracks whether a chat answer is streaming", () => {
    const queue = createJobQueue();

    expect(queue.isChatStreaming()).toBe(false);
    queue.setChatStreaming(true);
    expect(queue.isChatStreaming()).toBe(true);
  });
});

interface Gates {
  describe?: Promise<void>;
  draw?: Promise<void>;
}

function laneJob(log: string[], name: string, gates: Gates = {}, overrides: Partial<JobSpec> = {}): JobSpec {
  return spec(
    async ({ lane }) => {
      await lane("text", async () => {
        log.push(`${name}:describe`);
        await gates.describe;
      });
      await lane("image", async () => {
        log.push(`${name}:draw`);
        await gates.draw;
      });
    },
    { sharedGpu: false, ...overrides },
  );
}

const phases = (queue: ReturnType<typeof createJobQueue>) => queue.getSnapshot().jobs.map((j) => j.phase);

describe("createJobQueue lanes", () => {
  it("describes the next job while the previous one draws", async () => {
    const queue = createJobQueue();
    const draw = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { draw: draw.promise }));
    queue.enqueue(laneJob(log, "b"));
    await tick();

    expect(log).toEqual(["a:describe", "a:draw", "b:describe"]);
    expect(phases(queue)).toEqual(["drawing", "waiting"]);

    draw.resolve();
    await tick();
    expect(log).toEqual(["a:describe", "a:draw", "b:describe", "b:draw"]);
    expect(queue.getSnapshot().jobs).toEqual([]);
  });

  it("goes through queued, describing, waiting and drawing", async () => {
    const queue = createJobQueue();
    const firstDraw = deferred();
    const describe = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { draw: firstDraw.promise }));
    queue.enqueue(laneJob(log, "b", { describe: describe.promise }));
    queue.enqueue(laneJob(log, "c"));
    await tick();
    expect(phases(queue)).toEqual(["drawing", "describing", "queued"]);

    describe.resolve();
    await tick();
    expect(phases(queue)).toEqual(["drawing", "waiting", "queued"]);

    firstDraw.resolve();
    await tick();
    expect(queue.getSnapshot().jobs).toEqual([]);
  });

  it("describes at most as many jobs ahead of the generator as the lookahead allows", async () => {
    const queue = createJobQueue({ lookahead: 1 });
    const draw = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { draw: draw.promise }));
    queue.enqueue(laneJob(log, "b"));
    queue.enqueue(laneJob(log, "c"));
    await tick();

    expect(log).toEqual(["a:describe", "a:draw", "b:describe"]);

    draw.resolve();
    await tick();
    expect(log).toEqual(["a:describe", "a:draw", "b:describe", "b:draw", "c:describe", "c:draw"]);
  });

  it("lets a larger lookahead describe further ahead", async () => {
    const queue = createJobQueue({ lookahead: 2 });
    const draw = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { draw: draw.promise }));
    queue.enqueue(laneJob(log, "b"));
    queue.enqueue(laneJob(log, "c"));
    await tick();

    expect(log).toContain("c:describe");
    expect(log).not.toContain("b:draw");
    draw.resolve();
  });

  it("holds no lane while a job waits for review", async () => {
    const queue = createJobQueue();
    const approve = deferred();
    const log: string[] = [];

    queue.enqueue(
      spec(
        async ({ lane, setPhase }) => {
          await lane("text", async () => { log.push("a:describe"); });
          setPhase("reviewing");
          await approve.promise;
          await lane("image", async () => { log.push("a:draw"); });
        },
        { sharedGpu: false },
      ),
    );
    queue.enqueue(laneJob(log, "b"));
    queue.enqueue(laneJob(log, "c"));
    await tick();

    expect(log).toEqual(["a:describe", "b:describe", "b:draw", "c:describe", "c:draw"]);
    expect(phases(queue)).toEqual(["reviewing"]);

    approve.resolve();
    await tick();
    expect(log.at(-1)).toBe("a:draw");
  });

  it("waits for the text lane to describe again during review, then returns to review", async () => {
    const queue = createJobQueue();
    const otherDescribe = deferred();
    const approve = deferred();
    const log: string[] = [];
    let again!: () => Promise<void>;

    queue.enqueue(
      spec(
        async ({ lane, setPhase }) => {
          const describe = () => lane("text", async () => { log.push("a:describe"); });
          again = describe;
          await describe();
          setPhase("reviewing");
          await approve.promise;
        },
        { sharedGpu: false },
      ),
    );
    queue.enqueue(laneJob(log, "b", { describe: otherDescribe.promise }));
    await tick();
    expect(log).toEqual(["a:describe", "b:describe"]);

    const redescribed = again();
    await tick();
    expect(log).toEqual(["a:describe", "b:describe"]);

    otherDescribe.resolve();
    await redescribed;
    expect(log).toContain("a:describe");
    expect(log.filter((entry) => entry === "a:describe")).toHaveLength(2);
    expect(queue.getSnapshot().jobs[0].phase).toBe("reviewing");
    approve.resolve();
  });

  it("drops a job cancelled while it waits for the generator and moves on", async () => {
    const queue = createJobQueue();
    const draw = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { draw: draw.promise }));
    const second = queue.enqueue(laneJob(log, "b"));
    queue.enqueue(laneJob(log, "c"));
    await tick();
    expect(phases(queue)).toEqual(["drawing", "waiting", "queued"]);

    queue.cancel(second);
    await tick();
    expect(log).toEqual(["a:describe", "a:draw", "b:describe", "c:describe"]);

    draw.resolve();
    await tick();
    expect(log).not.toContain("b:draw");
    expect(log.at(-1)).toBe("c:draw");
    expect(queue.getSnapshot().notices).toHaveLength(2);
  });

  it("keeps the text lane while a cancelled description is still stopping", async () => {
    const queue = createJobQueue();
    const stop = deferred();
    const log: string[] = [];

    const first = queue.enqueue(laneJob(log, "a", { describe: stop.promise }));
    queue.enqueue(laneJob(log, "b"));
    await tick();

    queue.cancel(first);
    await tick();
    expect(log).toEqual(["a:describe"]);

    stop.resolve();
    await tick();
    expect(log).toEqual(["a:describe", "b:describe", "b:draw"]);
  });

  it("runs a job that only draws without waiting for descriptions", async () => {
    const queue = createJobQueue();
    const describe = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "a", { describe: describe.promise }));
    queue.enqueue(
      spec(({ lane }) => lane("image", async () => { log.push("prompt:draw"); }), { sharedGpu: false }),
    );
    await tick();

    expect(log).toEqual(["a:describe", "prompt:draw"]);
    describe.resolve();
  });

  it("gives a shared-GPU job both lanes for its whole run, review included", async () => {
    const queue = createJobQueue();
    const review = deferred();
    const log: string[] = [];

    queue.enqueue(
      spec(async ({ lane, setPhase }) => {
        await lane("text", async () => { log.push("shared:describe"); });
        setPhase("reviewing");
        await review.promise;
        await lane("image", async () => { log.push("shared:draw"); });
      }),
    );
    queue.enqueue(laneJob(log, "split"));
    await tick();
    expect(log).toEqual(["shared:describe"]);

    review.resolve();
    await tick();
    expect(log).toEqual(["shared:describe", "shared:draw", "split:describe", "split:draw"]);
  });

  it("starts a shared-GPU job only once a split job frees the generator", async () => {
    const queue = createJobQueue();
    const draw = deferred();
    const log: string[] = [];

    queue.enqueue(laneJob(log, "split", { draw: draw.promise }));
    await tick();
    queue.enqueue(laneJob(log, "shared", {}, { sharedGpu: true }));
    await tick();
    expect(log).toEqual(["split:describe", "split:draw"]);

    draw.resolve();
    await tick();
    expect(log).toEqual(["split:describe", "split:draw", "shared:describe", "shared:draw"]);
  });
});
