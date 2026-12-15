import { describe, expect, it } from "vitest";
import { withComplement } from "@/lib/image/prompt";

describe("withComplement", () => {
  it("joins with a comma when the prompt does not end in punctuation", () => {
    expect(withComplement("um gato", "photorealistic")).toBe("um gato, photorealistic");
  });

  it("joins with a space when the prompt already ends in punctuation", () => {
    expect(withComplement("A cat sits.", "photorealistic")).toBe("A cat sits. photorealistic");
    expect(withComplement("a cat,", "photorealistic")).toBe("a cat, photorealistic");
  });

  it("returns the prompt untouched, only trimmed, when there is no complement", () => {
    expect(withComplement("  um gato  ", "")).toBe("um gato");
    expect(withComplement("um gato", "   \n ")).toBe("um gato");
  });

  it("returns the complement alone for an empty prompt", () => {
    expect(withComplement("", "photorealistic")).toBe("photorealistic");
  });
});

describe("withComplement applied twice", () => {
  it("does not repeat a complement the prompt already ends with", () => {
    const once = withComplement("A cat sits.", "photorealistic");
    expect(withComplement(once, "photorealistic")).toBe(once);
  });
});
