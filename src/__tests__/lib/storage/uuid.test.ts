import { afterEach, describe, expect, it } from "vitest";
import { newId } from "@/lib/storage/uuid";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId", () => {
  const original = crypto.randomUUID;

  afterEach(() => {
    Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
  });

  it("returns a v4 uuid", () => {
    expect(newId()).toMatch(V4);
  });

  it("still returns a v4 uuid when crypto.randomUUID is missing, as on a plain http page", () => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });

    expect(newId()).toMatch(V4);
  });

  it("does not repeat itself", () => {
    expect(new Set(Array.from({ length: 200 }, () => newId())).size).toBe(200);
  });
});
