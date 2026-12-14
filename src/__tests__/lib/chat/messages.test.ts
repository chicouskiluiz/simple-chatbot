import { describe, expect, it } from "vitest";
import type { Message, Role } from "@/lib/db/database";
import {
  countAfter,
  isImageAnswer,
  isLastAnswer,
  isUnansweredQuestion,
  sceneTranscript,
  sceneUserContent,
  textHistory,
} from "@/lib/chat/messages";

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

describe("textHistory", () => {
  it("drops image answers and keeps everything else, including the image prompt", () => {
    const [prompt, image, reply] = conversation("uaa");
    prompt.imagePrompt = true;
    image.images = [new Blob(["x"], { type: "image/png" })];

    expect(textHistory([prompt, image, reply]).map((m) => m.id)).toEqual(["m0", "m2"]);
  });

  it("does not treat an empty images array as an image answer", () => {
    const [answer] = conversation("a");
    answer.images = [];

    expect(isImageAnswer(answer)).toBe(false);
  });
});

describe("sceneTranscript", () => {
  const labels = { user: "U", assistant: "A" };

  it("labels each turn by role, in order, separated by a blank line", () => {
    expect(sceneTranscript(conversation("uau"), labels, 1000)).toBe("U: u0\n\nA: a1\n\nU: u2");
  });

  it("skips image answers", () => {
    const messages = conversation("uau");
    messages[1].images = [new Blob(["x"], { type: "image/png" })];

    expect(sceneTranscript(messages, labels, 1000)).toBe("U: u0\n\nU: u2");
  });

  it("drops the oldest turns first when over budget, keeping the last one", () => {
    const messages = conversation("uauau");

    expect(sceneTranscript(messages, labels, 12)).toBe("A: a3\n\nU: u4");
    expect(sceneTranscript(messages, labels, 1)).toBe("U: u4");
  });
});

describe("sceneUserContent", () => {
  const parts = {
    chatInstructions: "Você é a narradora.",
    chatInstructionsHeading: "Instruções:",
    conversationHeading: "Conversa:",
    transcript: "U: oi",
    request: "Descreva.",
  };

  it("puts the chat instructions before the conversation when there are any", () => {
    expect(sceneUserContent(parts)).toBe(
      "Instruções:\nVocê é a narradora.\n\nConversa:\n\nU: oi\n\nDescreva.",
    );
  });

  it("leaves the instructions block out when empty or blank", () => {
    const expected = "Conversa:\n\nU: oi\n\nDescreva.";

    expect(sceneUserContent({ ...parts, chatInstructions: "" })).toBe(expected);
    expect(sceneUserContent({ ...parts, chatInstructions: "  \n " })).toBe(expected);
  });
});

describe("image-only messages", () => {
  const imageOnly = (id: string, content: string, createdAt: number): Message => ({
    id,
    chatId: "c",
    role: "assistant",
    content,
    imageOnly: true,
    imageGenerations: [],
    createdAt,
  });

  it("are sent to the model as the user's request", () => {
    const messages = [...conversation("ua"), imageOnly("img", "a castle", 9)];

    const history = textHistory(messages);

    expect(history.map((m) => [m.role, m.content])).toEqual([
      ["user", "u0"],
      ["assistant", "a1"],
      ["user", "a castle"],
    ]);
  });

  it("are never the last answer, and do not stop the text answer before them from being it", () => {
    const messages = [...conversation("ua"), imageOnly("img", "a castle", 9)];

    expect(isLastAnswer(messages, 2)).toBe(false);
    expect(isLastAnswer(messages, 1)).toBe(true);
  });

  it("do not make the question before them look unanswered", () => {
    const messages = [...conversation("u"), imageOnly("img", "a castle", 9)];

    expect(isUnansweredQuestion(messages, 0)).toBe(false);
  });

  it("are not image answers of the old kind", () => {
    expect(isImageAnswer(imageOnly("img", "a castle", 9))).toBe(false);
  });
});
