import { describe, expect, it } from "vitest";
import type { Message, Role } from "./db";
import { countAfter, isLastAnswer, isUnansweredQuestion } from "./messages";

function conversation(roles: string): Message[] {
  return [...roles].map((letter, i) => ({
    id: `m${i}`,
    chatId: "c",
    role: (letter === "u" ? "user" : "assistant") as Role,
    content: `${letter}${i}`,
    createdAt: i,
  }));
}

describe("isLastAnswer", () => {
  it("marks the only answer", () => {
    const messages = conversation("ua");

    expect(isLastAnswer(messages, 1)).toBe(true);
  });

  it("marks only the last answer of several", () => {
    const messages = conversation("uauaua");

    expect(isLastAnswer(messages, 1)).toBe(false);
    expect(isLastAnswer(messages, 3)).toBe(false);
    expect(isLastAnswer(messages, 5)).toBe(true);
  });

  it("is false for user messages", () => {
    const messages = conversation("ua");

    expect(isLastAnswer(messages, 0)).toBe(false);
  });

  it("stays true when a user message follows the last answer", () => {
    const messages = conversation("uau");

    expect(isLastAnswer(messages, 1)).toBe(true);
  });

  it("is false on an empty conversation or out of range", () => {
    expect(isLastAnswer([], 0)).toBe(false);
    expect(isLastAnswer(conversation("ua"), 9)).toBe(false);
    expect(isLastAnswer(conversation("ua"), -1)).toBe(false);
  });

  it("is false when there is no answer at all", () => {
    const messages = conversation("uu");

    expect(isLastAnswer(messages, 0)).toBe(false);
    expect(isLastAnswer(messages, 1)).toBe(false);
  });

  it("handles two answers in a row", () => {
    const messages = conversation("uaa");

    expect(isLastAnswer(messages, 1)).toBe(false);
    expect(isLastAnswer(messages, 2)).toBe(true);
  });
});

describe("countAfter", () => {
  it("counts the messages that follow", () => {
    const messages = conversation("uaua");

    expect(countAfter(messages, 0)).toBe(3);
    expect(countAfter(messages, 1)).toBe(2);
    expect(countAfter(messages, 2)).toBe(1);
  });

  it("is zero for the last message", () => {
    expect(countAfter(conversation("uaua"), 3)).toBe(0);
  });

  it("is zero out of range", () => {
    expect(countAfter(conversation("ua"), 5)).toBe(0);
    expect(countAfter(conversation("ua"), -1)).toBe(0);
    expect(countAfter([], 0)).toBe(0);
  });
});

describe("isUnansweredQuestion", () => {
  it("marks a question left without an answer", () => {
    const messages = conversation("uau");

    expect(isUnansweredQuestion(messages, 2)).toBe(true);
  });

  it("is false once the answer arrives", () => {
    const messages = conversation("uaua");

    expect(isUnansweredQuestion(messages, 0)).toBe(false);
    expect(isUnansweredQuestion(messages, 2)).toBe(false);
  });

  it("is false for the last answer", () => {
    expect(isUnansweredQuestion(conversation("ua"), 1)).toBe(false);
  });

  it("marks the first question of a brand new chat", () => {
    expect(isUnansweredQuestion(conversation("u"), 0)).toBe(true);
  });

  it("is false on an empty conversation or out of range", () => {
    expect(isUnansweredQuestion([], 0)).toBe(false);
    expect(isUnansweredQuestion(conversation("uau"), 9)).toBe(false);
    expect(isUnansweredQuestion(conversation("uau"), -1)).toBe(false);
  });
});

describe("button availability", () => {
  const canRegenerate = (messages: Message[], i: number) => isLastAnswer(messages, i);
  const canRevert = (messages: Message[], i: number) =>
    messages[i]?.role === "assistant" && countAfter(messages, i) > 0;

  it("offers regenerate but not revert on the last answer", () => {
    const messages = conversation("uaua");

    expect(canRegenerate(messages, 3)).toBe(true);
    expect(canRevert(messages, 3)).toBe(false);
  });

  it("offers revert but not regenerate on earlier answers", () => {
    const messages = conversation("uaua");

    expect(canRegenerate(messages, 1)).toBe(false);
    expect(canRevert(messages, 1)).toBe(true);
  });

  it("offers neither on user messages", () => {
    const messages = conversation("uaua");

    expect(canRegenerate(messages, 0)).toBe(false);
    expect(canRevert(messages, 0)).toBe(false);
  });

  it("never offers regenerate and resend on the same message", () => {
    const messages = conversation("uau");

    expect(canRegenerate(messages, 2)).toBe(false);
    expect(isUnansweredQuestion(messages, 1)).toBe(false);
    expect(canRegenerate(messages, 1)).toBe(true);
    expect(isUnansweredQuestion(messages, 2)).toBe(true);
  });
});
