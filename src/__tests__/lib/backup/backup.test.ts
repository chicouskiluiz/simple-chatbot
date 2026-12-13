import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { BackupError, backupFileName, createBackup, restoreBackup } from "@/lib/backup/backup";
import { DEFAULT_CHAT_OPTIONS } from "@/lib/chat/chatOptions";
import { addMessage, createChat, createProfile, db } from "@/lib/db/database";

async function wipe() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

async function failure(text: string) {
  try {
    await restoreBackup(text);
  } catch (error) {
    return error instanceof BackupError ? error.code : "other";
  }
  return null;
}

beforeEach(wipe);

describe("round trip", () => {
  it("restores chats, messages, profiles and settings", async () => {
    const chat = await createChat("qwen", "be brief");
    await addMessage(chat.id, "user", "hello");
    await createProfile("Writer", "qwen", "write", DEFAULT_CHAT_OPTIONS);
    await db.settings.put({ key: "simple-chatbot:settings", value: { baseUrl: "http://x" } });
    const text = await createBackup();

    await wipe();
    await restoreBackup(text);

    expect((await db.chats.toArray()).map((c) => c.id)).toEqual([chat.id]);
    expect((await db.messages.toArray()).map((m) => m.content)).toEqual(["hello"]);
    expect((await db.profiles.toArray()).map((p) => p.name)).toEqual(["Writer"]);
    expect((await db.settings.get("simple-chatbot:settings"))?.value).toEqual({ baseUrl: "http://x" });
  });

  it("brings images back as Blobs with their bytes and type", async () => {
    const chat = await createChat("qwen", "");
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    await addMessage(chat.id, "assistant", "", {
      images: [new Blob([bytes], { type: "image/png" })],
    });
    const text = await createBackup();

    await wipe();
    await restoreBackup(text);

    const [message] = await db.messages.toArray();
    const [image] = message.images ?? [];
    expect(image).toBeInstanceOf(Blob);
    expect(image.type).toBe("image/png");
    expect(Array.from(new Uint8Array(await image.arrayBuffer()))).toEqual(Array.from(bytes));
  });

  it("covers every table in the database, including ones added later", async () => {
    const parsed = JSON.parse(await createBackup());

    expect(Object.keys(parsed.tables).sort()).toEqual(db.tables.map((t) => t.name).sort());
  });
});

describe("restore", () => {
  it("replaces what exists instead of merging", async () => {
    const text = await createBackup();
    await createChat("qwen", "leftover");

    await restoreBackup(text);

    expect(await db.chats.count()).toBe(0);
  });

  it("leaves the database untouched when a row cannot be written", async () => {
    const kept = await createChat("qwen", "keep me");
    const file = JSON.parse(await createBackup());
    file.tables.chats = [{ id: "dup", title: "", systemPrompt: "", model: "", createdAt: 1, updatedAt: 1 }, { id: "dup" }];

    await expect(restoreBackup(JSON.stringify(file))).rejects.toThrow();

    expect((await db.chats.toArray()).map((c) => c.id)).toEqual([kept.id]);
  });

  it("rejects text that is not JSON", async () => {
    expect(await failure("{nope")).toBe("notJson");
  });

  it("rejects JSON that is not a backup", async () => {
    expect(await failure(JSON.stringify({ name: "x" }))).toBe("notBackup");
  });

  it("rejects an unknown format version", async () => {
    const file = JSON.parse(await createBackup());
    file.version = 99;

    expect(await failure(JSON.stringify(file))).toBe("unsupportedVersion");
  });

  it("rejects a backup from a newer database", async () => {
    const file = JSON.parse(await createBackup());
    file.dbVersion = db.verno + 1;

    expect(await failure(JSON.stringify(file))).toBe("newerDatabase");
  });

  it("rejects a table the database does not have", async () => {
    const file = JSON.parse(await createBackup());
    file.tables.mystery = [];

    expect(await failure(JSON.stringify(file))).toBe("badTable");
  });

  it("does not touch the database when the file is rejected", async () => {
    const chat = await createChat("qwen", "keep me");

    await failure("{nope");

    expect((await db.chats.toArray()).map((c) => c.id)).toEqual([chat.id]);
  });
});

describe("backupFileName", () => {
  it("carries the date", () => {
    expect(backupFileName(new Date("2026-12-13T10:00:00Z"))).toBe("simple-chatbot-backup-2026-12-13.json");
  });
});
