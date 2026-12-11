import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHAT_OPTIONS,
  NUM_CTX_MAX,
  NUM_CTX_MIN,
  clampNumCtx,
  clampNumPredict,
  clampSlider,
  normalizeOptions,
  withOptions,
} from "@/lib/chat/chatOptions";

describe("withOptions", () => {
  it("returns the defaults for a chat that predates the feature", () => {
    expect(withOptions(undefined)).toEqual(DEFAULT_CHAT_OPTIONS);
  });

  it("keeps the stored values", () => {
    expect(withOptions({ temperature: 0.2, think: "high" })).toMatchObject({
      temperature: 0.2,
      think: "high",
    });
  });

  it("fills only the fields the stored object is missing", () => {
    expect(withOptions({ temperature: 0.2 }).topK).toBe(DEFAULT_CHAT_OPTIONS.topK);
  });

  it("does not mutate the defaults", () => {
    withOptions({ temperature: 0 }).temperature = 1;

    expect(DEFAULT_CHAT_OPTIONS.temperature).toBe(0.7);
  });
});

describe("clampSlider", () => {
  it("holds a value inside the range", () => {
    expect(clampSlider("temperature", 0.4)).toBe(0.4);
  });

  it("pulls a value above the ceiling back down", () => {
    expect(clampSlider("temperature", 5)).toBe(1);
    expect(clampSlider("topK", 500)).toBe(100);
  });

  it("pulls a negative value up to the floor", () => {
    expect(clampSlider("minP", -3)).toBe(0);
  });

  it("falls back to the default when the value is not a number", () => {
    expect(clampSlider("topP", Number.NaN)).toBe(DEFAULT_CHAT_OPTIONS.topP);
  });
});

describe("clampNumCtx", () => {
  it("keeps any integer inside the range, not just multiples of 1024", () => {
    expect(clampNumCtx(20000)).toBe(20000);
    expect(clampNumCtx(4097)).toBe(4097);
  });

  it("clamps to the ends", () => {
    expect(clampNumCtx(10)).toBe(NUM_CTX_MIN);
    expect(clampNumCtx(999999)).toBe(NUM_CTX_MAX);
  });

  it("rounds a fractional value", () => {
    expect(clampNumCtx(4096.7)).toBe(4097);
  });

  it("falls back to the default when the field is cleared", () => {
    expect(clampNumCtx(Number.NaN)).toBe(DEFAULT_CHAT_OPTIONS.numCtx);
  });
});

describe("clampNumPredict", () => {
  it("allows -1, which means no limit", () => {
    expect(clampNumPredict(-1, 16384)).toBe(-1);
  });

  it("does not go below -1", () => {
    expect(clampNumPredict(-50, 16384)).toBe(-1);
  });

  it("is capped by the context window, not by the absolute maximum", () => {
    expect(clampNumPredict(99999, 8192)).toBe(8192);
  });

  it("respects a context window that was itself out of range", () => {
    expect(clampNumPredict(99999, 10)).toBe(NUM_CTX_MIN);
  });
});

describe("normalizeOptions", () => {
  it("leaves a valid set untouched", () => {
    expect(normalizeOptions(DEFAULT_CHAT_OPTIONS)).toEqual(DEFAULT_CHAT_OPTIONS);
  });

  it("shrinks numPredict when numCtx no longer fits it", () => {
    const options = normalizeOptions({ ...DEFAULT_CHAT_OPTIONS, numCtx: 2048, numPredict: 16384 });

    expect(options.numPredict).toBe(2048);
  });

  it("clamps numCtx before using it as the numPredict ceiling", () => {
    const options = normalizeOptions({
      ...DEFAULT_CHAT_OPTIONS,
      numCtx: 999999,
      numPredict: 999999,
    });

    expect(options).toMatchObject({ numCtx: NUM_CTX_MAX, numPredict: NUM_CTX_MAX });
  });

  it("rejects a think level that is not on the list", () => {
    const options = normalizeOptions({
      ...DEFAULT_CHAT_OPTIONS,
      think: "ultra" as never,
    });

    expect(options.think).toBe(false);
  });

  it("keeps every valid think level", () => {
    for (const think of [false, true, "low", "medium", "high", "max"] as const) {
      expect(normalizeOptions({ ...DEFAULT_CHAT_OPTIONS, think }).think).toBe(think);
    }
  });
});
