import { describe, expect, it } from "vitest";
import type { Message } from "@/lib/db/database";
import { chatImages, stepIndex } from "@/lib/ui/gallery";

const blob = (name: string) => new Blob([name], { type: "image/png" });

function message(id: string, extra: Partial<Message> = {}): Message {
  return { id, chatId: "c", role: "assistant", content: "", createdAt: 0, ...extra };
}

describe("chatImages", () => {
  it("lists every image in the order the chat shows them", () => {
    const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map(blob);
    const messages = [
      message("1", { images: [a, b] }),
      message("2"),
      message("3", {
        images: [c],
        imageGenerations: [
          { id: "g1", prompt: "", images: [d], createdAt: 0 },
          { id: "g2", prompt: "", images: [e], createdAt: 0 },
        ],
      }),
    ];

    expect(chatImages(messages)).toEqual([a, b, c, d, e]);
    expect(chatImages(messages)[3]).toBe(d);
  });

  it("is empty for a chat without images", () => {
    expect(chatImages([message("1"), message("2", { role: "user" })])).toEqual([]);
  });
});

describe("stepIndex", () => {
  it("moves by the delta", () => {
    expect(stepIndex(1, 1, 3)).toBe(2);
    expect(stepIndex(1, -1, 3)).toBe(0);
  });

  it("stops at both ends instead of wrapping", () => {
    expect(stepIndex(0, -1, 3)).toBe(0);
    expect(stepIndex(2, 1, 3)).toBe(2);
  });
});
