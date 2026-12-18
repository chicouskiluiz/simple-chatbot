import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { addMessage, createChat, db } from "@/lib/db/database";
import { cookieExpirations, eraseLocalData } from "@/lib/storage/erase";

describe("eraseLocalData", () => {
  it("deletes the app database and any other database of the origin", async () => {
    const chat = await createChat("qwen", "be brief");
    await addMessage(chat.id, "user", "hello");
    const other = new Dexie("other-db");
    other.version(1).stores({ items: "id" });
    await other.table("items").put({ id: 1 });
    other.close();

    await eraseLocalData();

    const names = (await indexedDB.databases()).map((info) => info.name);
    expect(names).not.toContain("simple-chatbot");
    expect(names).not.toContain("other-db");
    expect(names).not.toContain(db.name);
  });
});

describe("cookieExpirations", () => {
  it("returns nothing when there are no cookies", () => {
    expect(cookieExpirations("", "localhost", "/")).toEqual([]);
  });

  it("expires each cookie on every path prefix", () => {
    const result = cookieExpirations("a=1; b=2", "localhost", "/app/chat");
    expect(result).toHaveLength(6);
    expect(result).toContain("a=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/");
    expect(result).toContain("b=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/app/chat");
  });

  it("adds the parent domains of a host name but not of an IP", () => {
    const named = cookieExpirations("a=1", "app.example.com", "/");
    expect(named).toContain("a=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=example.com");
    expect(named).toContain(
      "a=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=app.example.com",
    );
    expect(cookieExpirations("a=1", "192.168.1.4", "/")).toHaveLength(1);
  });
});
