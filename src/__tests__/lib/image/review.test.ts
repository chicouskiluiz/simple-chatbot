import { describe, expect, it } from "vitest";
import { createReviewQueue } from "@/lib/image/review";

const regenerate = async () => "again";

describe("createReviewQueue", () => {
  it("resolves with the approved text and clears the request", async () => {
    const queue = createReviewQueue();
    const pending = queue.request({
      chatId: "c1",
      prompt: "a cat",
      signal: new AbortController().signal,
      regenerate,
    });

    const [request] = queue.getSnapshot().requests;
    expect(request.prompt).toBe("a cat");
    queue.approve(request.id, "a dog");

    await expect(pending).resolves.toBe("a dog");
    expect(queue.getSnapshot().requests).toEqual([]);
  });

  it("rejects with an AbortError when cancelled", async () => {
    const queue = createReviewQueue();
    const pending = queue.request({
      chatId: "c1",
      prompt: "a cat",
      signal: new AbortController().signal,
      regenerate,
    });

    queue.cancel(queue.getSnapshot().requests[0].id);

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(queue.getSnapshot().requests).toEqual([]);
  });

  it("drops the request when the job is aborted while it waits", async () => {
    const queue = createReviewQueue();
    const controller = new AbortController();
    const pending = queue.request({ chatId: "c1", prompt: "a cat", signal: controller.signal, regenerate });

    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(queue.getSnapshot().requests).toEqual([]);
  });

  it("rejects at once when the signal is already aborted", async () => {
    const queue = createReviewQueue();
    const controller = new AbortController();
    controller.abort();

    await expect(
      queue.request({ chatId: "c1", prompt: "a cat", signal: controller.signal, regenerate }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(queue.getSnapshot().requests).toEqual([]);
  });
});
