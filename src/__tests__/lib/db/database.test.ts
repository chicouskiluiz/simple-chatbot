import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addMessage,
  createChat,
  db,
  deleteChat,
  deleteMessage,
  deleteMessagesFrom,
  messagesUpTo,
  removeGeneration,
  removeImage,
  saveGeneration,
  createProfile,
  deleteProfile,
  duplicateProfile,
  updateProfile,
  titleFrom,
  updateChat,
  updateMessage,
  type Message,
} from "@/lib/db/database";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";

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
  await db.profiles.clear();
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

  it("remembers the profile it was created from, and has none by default", async () => {
    const withProfile = await createChat("m", "p", undefined, "profile-1");
    const without = await createChat("m", "p");

    expect(withProfile.profileId).toBe("profile-1");
    expect((await db.chats.get(withProfile.id))?.profileId).toBe("profile-1");
    expect(without.profileId).toBeUndefined();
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

describe("profiles", () => {
  it("round-trips a profile through the store", async () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, temperature: 0.2, numCtx: 32768 };
    const profile = await createProfile("Revisor", "qwen3:8b", "revise o código", options);

    expect(await db.profiles.get(profile.id)).toEqual({
      id: profile.id,
      name: "Revisor",
      model: "qwen3:8b",
      systemPrompt: "revise o código",
      options,
      createdAt: START,
      updatedAt: START,
    });
  });

  it("stores the image prompts of a profile and of the chat created from it", async () => {
    const { imagePrompts } = { imagePrompts: { complementaryPrompt: "aquarela", negativePrompt: "foto" } };
    const profile = await createProfile("A", "m", "p", DEFAULT_CHAT_OPTIONS, imagePrompts);
    const chat = await createChat("m", "p", DEFAULT_CHAT_OPTIONS, profile.id, imagePrompts);

    expect((await db.profiles.get(profile.id))?.imagePrompts).toEqual(imagePrompts);
    expect(await db.chats.get(chat.id)).toMatchObject({ profileId: profile.id, imagePrompts });
  });

  it("moves updatedAt on edit but never createdAt", async () => {
    const profile = await createProfile("Revisor", "qwen3:8b", "p", DEFAULT_CHAT_OPTIONS);
    advance(5000);

    await updateProfile(profile.id, { name: "Revisor sênior" });

    const stored = await db.profiles.get(profile.id);
    expect(stored?.name).toBe("Revisor sênior");
    expect(stored?.createdAt).toBe(START);
    expect(stored?.updatedAt).toBe(START + 5000);
  });

  it("duplicates a profile under a new name, copying everything else", async () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, temperature: 0.2, numCtx: 8192 };
    const imagePrompts = { complementaryPrompt: "oil painting", negativePrompt: "blurry" };
    const source = await createProfile("Revisor", "qwen3:8b", "revise", options, imagePrompts);
    advance(1000);

    const copy = await duplicateProfile(source.id, "Revisor 2");

    expect(copy?.id).not.toBe(source.id);
    expect(await db.profiles.get(copy!.id)).toEqual({
      ...source,
      id: copy!.id,
      name: "Revisor 2",
      createdAt: START + 1000,
      updatedAt: START + 1000,
    });
    expect(await db.profiles.get(source.id)).toEqual(source);
  });

  it("keeps the copy independent from the original", async () => {
    const source = await createProfile("A", "m", "p", DEFAULT_CHAT_OPTIONS);
    const copy = await duplicateProfile(source.id, "B");

    await updateProfile(source.id, { systemPrompt: "changed" });
    await deleteProfile(source.id);

    expect(await db.profiles.toArray()).toEqual([copy]);
  });

  it("creates nothing when the profile to duplicate is gone", async () => {
    expect(await duplicateProfile("missing", "B")).toBeUndefined();
    expect(await db.profiles.count()).toBe(0);
  });

  it("deletes one profile without touching the others", async () => {
    const first = await createProfile("A", "m", "p", DEFAULT_CHAT_OPTIONS);
    advance(1000);
    const second = await createProfile("B", "m", "p", DEFAULT_CHAT_OPTIONS);

    await deleteProfile(first.id);

    expect(await db.profiles.toArray()).toEqual([expect.objectContaining({ id: second.id })]);
  });

  it("leaves chats and messages alone — profiles only seed new chats", async () => {
    const chat = await createChat("m", "p");
    await addMessage(chat.id, "user", "oi");
    const profile = await createProfile("A", "outro:modelo", "outro prompt", DEFAULT_CHAT_OPTIONS);

    await deleteProfile(profile.id);

    expect(await db.chats.get(chat.id)).toMatchObject({ model: "m", systemPrompt: "p" });
    expect(await contentsOf(chat.id)).toEqual(["oi"]);
  });

  it("stores the options a chat is created with", async () => {
    const options = { ...DEFAULT_CHAT_OPTIONS, temperature: 0.1, think: "high" as const };
    const chat = await createChat("qwen3:8b", "do perfil", options);

    expect(await db.chats.get(chat.id)).toMatchObject({
      model: "qwen3:8b",
      systemPrompt: "do perfil",
      options,
    });
  });
});

describe("image messages", () => {
  it("stores and reads back an image blob with its bytes", async () => {
    const chat = await createChat("m", "");
    const bytes = [137, 80, 78, 71];
    const message = await addMessage(chat.id, "assistant", "", {
      images: [new Blob([new Uint8Array(bytes)], { type: "image/png" })],
    });

    const stored = await db.messages.get(message.id);

    expect(stored?.images).toHaveLength(1);
    expect(stored?.images?.[0].type).toBe("image/png");
    expect(Array.from(new Uint8Array(await stored!.images![0].arrayBuffer()))).toEqual(bytes);
  });

  it("keeps the image and imagePrompt flag through an edit of the content", async () => {
    const chat = await createChat("m", "");
    const question = await addMessage(chat.id, "user", "um gato", { imagePrompt: true });

    await updateMessage(question.id, { content: "um cachorro" });

    const stored = await db.messages.get(question.id);
    expect(stored?.content).toBe("um cachorro");
    expect(stored?.imagePrompt).toBe(true);
  });
});

describe("image generations", () => {
  const generation = (id: string, prompt: string) => ({
    id,
    prompt,
    images: [new Blob(["x"], { type: "image/png" })],
    createdAt: Date.now(),
  });

  it("appends a generation and replaces one that has the same id", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");

    await saveGeneration(message.id, generation("g1", "first"));
    await saveGeneration(message.id, generation("g2", "second"));
    await saveGeneration(message.id, generation("g1", "first again"));

    const stored = await db.messages.get(message.id);
    expect(stored?.imageGenerations?.map((g) => [g.id, g.prompt])).toEqual([
      ["g1", "first again"],
      ["g2", "second"],
    ]);
    expect(stored?.content).toBe("text");
  });

  it("does not bring back a message that was deleted while the image was being drawn", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");
    await deleteMessage(message.id);

    await saveGeneration(message.id, generation("g1", "late"));

    expect(await db.messages.get(message.id)).toBeUndefined();
  });

  it("removes only the generation asked for", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");
    await saveGeneration(message.id, generation("g1", "first"));
    await saveGeneration(message.id, generation("g2", "second"));

    await removeGeneration(message.id, "g1");

    const stored = await db.messages.get(message.id);
    expect(stored?.imageGenerations?.map((g) => g.id)).toEqual(["g2"]);
  });

  it("keeps both results when two generations finish at the same time", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");

    await Promise.all([
      saveGeneration(message.id, generation("g1", "first")),
      saveGeneration(message.id, generation("g2", "second")),
    ]);

    const stored = await db.messages.get(message.id);
    expect(stored?.imageGenerations).toHaveLength(2);
  });

  it("lists the messages up to the one asked for, and null when it is gone", async () => {
    const chat = await createChat("m", "");
    const [a, b, c] = await seed(chat.id, ["a", "b", "c"]);

    expect((await messagesUpTo(chat.id, b.id))?.map((m) => m.content)).toEqual(["a", "b"]);
    expect((await messagesUpTo(chat.id, c.id))?.length).toBe(3);

    await deleteMessage(a.id);
    expect(await messagesUpTo(chat.id, a.id)).toBeNull();
  });
});

describe("removeImage", () => {
  const png = (name: string) => new Blob([name], { type: "image/png" });
  const texts = async (blobs: Blob[] | undefined) => Promise.all((blobs ?? []).map((b) => b.text()));

  it("removes one image of a generation and keeps the rest in order", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");
    await saveGeneration(message.id, { id: "g1", prompt: "p", images: [png("a"), png("b"), png("c")], createdAt: 1 });
    await saveGeneration(message.id, { id: "g2", prompt: "q", images: [png("d")], createdAt: 2 });

    expect(await removeImage(message.id, 1, "g1")).toBe("image");

    const stored = await db.messages.get(message.id);
    expect(await texts(stored?.imageGenerations?.[0].images)).toEqual(["a", "c"]);
    expect(stored?.imageGenerations?.[0].prompt).toBe("p");
    expect(await texts(stored?.imageGenerations?.[1].images)).toEqual(["d"]);
  });

  it("drops the generation when its last image goes", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "text");
    await saveGeneration(message.id, { id: "g1", prompt: "p", images: [png("a")], createdAt: 1 });

    expect(await removeImage(message.id, 0, "g1")).toBe("generation");

    const stored = await db.messages.get(message.id);
    expect(stored?.imageGenerations).toEqual([]);
    expect(stored?.content).toBe("text");
  });

  it("removes one image of an image answer, and the answer with its last image", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "", { images: [png("a"), png("b")] });

    expect(await removeImage(message.id, 0)).toBe("image");
    expect(await texts((await db.messages.get(message.id))?.images)).toEqual(["b"]);

    expect(await removeImage(message.id, 0)).toBe("message");
    expect(await db.messages.get(message.id)).toBeUndefined();
  });

  it("changes nothing for an index, generation or message that does not exist", async () => {
    const chat = await createChat("m", "");
    const message = await addMessage(chat.id, "assistant", "", { images: [png("a")] });

    expect(await removeImage(message.id, 3)).toBeNull();
    expect(await removeImage(message.id, 0, "missing")).toBeNull();
    expect(await removeImage("missing", 0)).toBeNull();
    expect(await texts((await db.messages.get(message.id))?.images)).toEqual(["a"]);
  });
});
