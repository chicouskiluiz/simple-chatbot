import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addMessage,
  createChat,
  db,
  deleteChat,
  deleteMessage,
  deleteMessagesFrom,
  titleFrom,
  updateChat,
  updateMessage,
  type Message,
} from "./db";

const START = new Date("2026-08-17T12:00:00Z").getTime();

function advance(ms: number) {
  vi.setSystemTime(new Date(Date.now() + ms));
}

async function seed(chatId: string, contents: string[]) {
  const created: Message[] = [];
  for (const content of contents) {
    created.push(await addMessage(chatId, "user", content));
    advance(1000);
  }
  return created;
}

async function contentsOf(chatId: string) {
  const messages = await db.messages.where("chatId").equals(chatId).sortBy("createdAt");
  return messages.map((m) => m.content);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(START));
  await db.messages.clear();
  await db.chats.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("deleteMessagesFrom", () => {
  it("deletes the message at the cut and everything after it", async () => {
    const chat = await createChat("m", "p");
    const messages = await seed(chat.id, ["a", "b", "c", "d"]);

    await deleteMessagesFrom(chat.id, messages[2].createdAt);

    expect(await contentsOf(chat.id)).toEqual(["a", "b"]);
  });

  it("keeps everything when the cut is after the last message", async () => {
    const chat = await createChat("m", "p");
    const messages = await seed(chat.id, ["a", "b"]);

    await deleteMessagesFrom(chat.id, messages[1].createdAt + 1);

    expect(await contentsOf(chat.id)).toEqual(["a", "b"]);
  });

  it("empties the chat when the cut is the first message", async () => {
    const chat = await createChat("m", "p");
    const messages = await seed(chat.id, ["a", "b"]);

    await deleteMessagesFrom(chat.id, messages[0].createdAt);

    expect(await contentsOf(chat.id)).toEqual([]);
  });

  it("never touches another chat, even at the same timestamps", async () => {
    const kept = await createChat("m", "p");
    const cut = await createChat("m", "p");

    vi.setSystemTime(new Date(START));
    await seed(kept.id, ["k1", "k2", "k3"]);
    vi.setSystemTime(new Date(START));
    const cutMessages = await seed(cut.id, ["c1", "c2", "c3"]);

    await deleteMessagesFrom(cut.id, cutMessages[1].createdAt);

    expect(await contentsOf(kept.id)).toEqual(["k1", "k2", "k3"]);
    expect(await contentsOf(cut.id)).toEqual(["c1"]);
  });

  it("deletes messages that share the cut timestamp", async () => {
    const chat = await createChat("m", "p");
    const first = await addMessage(chat.id, "user", "a");
    await addMessage(chat.id, "assistant", "b");

    await deleteMessagesFrom(chat.id, first.createdAt);

    expect(await contentsOf(chat.id)).toEqual([]);
  });

  it("does nothing on a chat with no messages", async () => {
    const chat = await createChat("m", "p");

    await expect(deleteMessagesFrom(chat.id, START)).resolves.toBeUndefined();
  });
});

describe("deleteChat", () => {
  it("removes the chat and its messages", async () => {
    const chat = await createChat("m", "p");
    await seed(chat.id, ["a", "b"]);

    await deleteChat(chat.id);

    expect(await db.chats.get(chat.id)).toBeUndefined();
    expect(await contentsOf(chat.id)).toEqual([]);
  });

  it("leaves other chats untouched", async () => {
    const removed = await createChat("m", "p");
    const kept = await createChat("m", "p");
    await seed(removed.id, ["a"]);
    await seed(kept.id, ["b"]);

    await deleteChat(removed.id);

    expect(await db.chats.get(kept.id)).toBeDefined();
    expect(await contentsOf(kept.id)).toEqual(["b"]);
  });
});

describe("createChat", () => {
  it("starts with no title so the UI can translate a placeholder", async () => {
    const chat = await createChat("qwen", "be brief");

    expect(chat.title).toBe("");
    expect(chat.systemPrompt).toBe("be brief");
    expect(chat.model).toBe("qwen");
  });

  it("gives each chat its own id", async () => {
    const a = await createChat("m", "p");
    const b = await createChat("m", "p");

    expect(a.id).not.toBe(b.id);
  });
});

describe("addMessage", () => {
  it("stores thinking and stats when given", async () => {
    const chat = await createChat("m", "p");
    const message = await addMessage(chat.id, "assistant", "hi", {
      thinking: "hmm",
      stats: { evalCount: 10 },
    });

    const stored = await db.messages.get(message.id);
    expect(stored?.thinking).toBe("hmm");
    expect(stored?.stats).toEqual({ evalCount: 10 });
  });

  it("leaves thinking and stats undefined when omitted", async () => {
    const chat = await createChat("m", "p");
    const message = await addMessage(chat.id, "user", "hi");

    const stored = await db.messages.get(message.id);
    expect(stored?.thinking).toBeUndefined();
    expect(stored?.stats).toBeUndefined();
  });

  it("bumps the chat updatedAt so the sidebar reorders", async () => {
    const chat = await createChat("m", "p");
    advance(5000);
    await addMessage(chat.id, "user", "hi");

    const stored = await db.chats.get(chat.id);
    expect(stored?.updatedAt).toBe(START + 5000);
  });
});

describe("updateChat", () => {
  it("refreshes updatedAt on every change", async () => {
    const chat = await createChat("m", "p");
    advance(1000);
    await updateChat(chat.id, { title: "renamed" });

    const stored = await db.chats.get(chat.id);
    expect(stored?.title).toBe("renamed");
    expect(stored?.updatedAt).toBe(START + 1000);
  });
});

describe("titleFrom", () => {
  it("keeps a short question as is", () => {
    expect(titleFrom("Qual a capital da França?")).toBe("Qual a capital da França?");
  });

  it("collapses whitespace and newlines", () => {
    expect(titleFrom("  many   spaces\nand lines  ")).toBe("many spaces and lines");
  });

  it("truncates at 40 characters with an ellipsis", () => {
    const title = titleFrom("a".repeat(60));

    expect(title).toBe(`${"a".repeat(40)}…`);
    expect(title).toHaveLength(41);
  });

  it("keeps exactly 40 characters untouched", () => {
    expect(titleFrom("a".repeat(40))).toBe("a".repeat(40));
  });

  it("does not leave a trailing space before the ellipsis", () => {
    const title = titleFrom(`${"a".repeat(39)} word`);

    expect(title).toBe(`${"a".repeat(39)}…`);
  });

  it("returns an empty title for blank input, so the UI falls back", () => {
    expect(titleFrom("   ")).toBe("");
  });
});

describe("newId without crypto.randomUUID", () => {
  const original = crypto.randomUUID;

  beforeEach(() => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
  });

  it("still produces a valid v4 uuid", async () => {
    const chat = await createChat("llama3", "");
    expect(chat.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("does not collide across many ids", async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 500; i++) {
      ids.add((await addMessage("chat-1", "user", `m${i}`)).id);
    }
    expect(ids.size).toBe(500);
  });

  it("keeps rows addressable, so deletion still works", async () => {
    const chat = await createChat("llama3", "");
    await seed(chat.id, ["a", "b"]);
    await deleteChat(chat.id);
    expect(await db.chats.get(chat.id)).toBeUndefined();
  });
});

describe("deleteMessage", () => {
  it("removes only the target", async () => {
    const [, second] = await seed("chat-1", ["a", "b", "c"]);

    await deleteMessage(second.id);

    expect(await contentsOf("chat-1")).toEqual(["a", "c"]);
  });

  it("leaves the surrounding messages untouched, gap and all", async () => {
    const created = await seed("chat-1", ["a", "b", "c"]);

    await deleteMessage(created[1].id);

    const kept = await db.messages.where("chatId").equals("chat-1").sortBy("createdAt");
    expect(kept.map((m) => m.createdAt)).toEqual([created[0].createdAt, created[2].createdAt]);
  });

  it("does not touch other chats", async () => {
    const [only] = await seed("chat-1", ["a"]);
    await seed("chat-2", ["x", "y"]);

    await deleteMessage(only.id);

    expect(await contentsOf("chat-2")).toEqual(["x", "y"]);
  });

  it("is a no-op for an unknown id", async () => {
    await seed("chat-1", ["a", "b"]);

    await deleteMessage("nope");

    expect(await contentsOf("chat-1")).toEqual(["a", "b"]);
  });
});

describe("updateMessage", () => {
  it("replaces the content", async () => {
    const [message] = await seed("chat-1", ["original"]);

    await updateMessage(message.id, { content: "edited" });

    expect((await db.messages.get(message.id))?.content).toBe("edited");
  });

  it("keeps createdAt, so an edit does not reorder the chat", async () => {
    const created = await seed("chat-1", ["a", "b", "c"]);
    advance(60_000);

    await updateMessage(created[1].id, { content: "edited" });

    expect((await db.messages.get(created[1].id))?.createdAt).toBe(created[1].createdAt);
    expect(await contentsOf("chat-1")).toEqual(["a", "edited", "c"]);
  });

  it("keeps thinking and stats that the edit did not mention", async () => {
    const message = await addMessage("chat-1", "assistant", "original", {
      thinking: "reasoning",
      stats: { evalCount: 12, contextWindow: 16384 },
    });

    await updateMessage(message.id, { content: "edited" });

    const stored = await db.messages.get(message.id);
    expect(stored?.thinking).toBe("reasoning");
    expect(stored?.stats).toEqual({ evalCount: 12, contextWindow: 16384 });
  });
});
