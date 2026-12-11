import { describe, expect, it } from "vitest";
import {
  contextUsage,
  formatCount,
  formatDuration,
  formatRatio,
  tokensPerSecond,
} from "@/lib/ui/stats";

describe("contextUsage", () => {
  it("adds prompt and generated tokens", () => {
    expect(contextUsage({ promptEvalCount: 39, evalCount: 243, contextWindow: 16384 })).toEqual({
      used: 282,
      total: 16384,
      ratio: 282 / 16384,
    });
  });

  it("counts a missing side as zero", () => {
    expect(contextUsage({ promptEvalCount: 100, contextWindow: 1000 })?.used).toBe(100);
    expect(contextUsage({ evalCount: 100, contextWindow: 1000 })?.used).toBe(100);
  });

  it("returns null without a context window", () => {
    expect(contextUsage({ promptEvalCount: 39, evalCount: 243 })).toBeNull();
  });

  it("returns null when the context window is zero, avoiding a division by zero", () => {
    expect(contextUsage({ promptEvalCount: 39, contextWindow: 0 })).toBeNull();
  });

  it("returns null when no tokens were counted", () => {
    expect(contextUsage({ contextWindow: 16384 })).toBeNull();
    expect(contextUsage({ promptEvalCount: 0, evalCount: 0, contextWindow: 16384 })).toBeNull();
  });

  it("reports a ratio above one when the conversation overflows", () => {
    const usage = contextUsage({ promptEvalCount: 2000, contextWindow: 1000 });
    expect(usage?.ratio).toBe(2);
  });
});

describe("tokensPerSecond", () => {
  it("converts nanoseconds to tokens per second", () => {
    expect(tokensPerSecond({ evalCount: 70, evalDuration: 1_000_000_000 })).toBe(70);
  });

  it("matches the rate measured against the real server", () => {
    const rate = tokensPerSecond({ evalCount: 70, evalDuration: 1069642000 });
    expect(rate).toBeCloseTo(65.4, 1);
  });

  it("returns null when a field is missing", () => {
    expect(tokensPerSecond({ evalCount: 70 })).toBeNull();
    expect(tokensPerSecond({ evalDuration: 1000 })).toBeNull();
    expect(tokensPerSecond({})).toBeNull();
  });

  it("returns null instead of dividing by zero", () => {
    expect(tokensPerSecond({ evalCount: 70, evalDuration: 0 })).toBeNull();
  });
});

describe("formatDuration", () => {
  it("shows milliseconds below one second", () => {
    expect(formatDuration("en", 456_000_000)).toBe("456 ms");
  });

  it("switches to seconds at exactly one second", () => {
    expect(formatDuration("en", 999_000_000)).toBe("999 ms");
    expect(formatDuration("en", 1_000_000_000)).toBe("1 s");
  });

  it("keeps at most two decimals in seconds", () => {
    expect(formatDuration("en", 1587309500)).toBe("1.59 s");
  });

  it("follows the locale decimal separator", () => {
    expect(formatDuration("pt", 1587309500)).toBe("1,59 s");
  });

  it("returns null for a missing duration", () => {
    expect(formatDuration("en", undefined)).toBeNull();
  });

  it("formats zero rather than treating it as missing", () => {
    expect(formatDuration("en", 0)).toBe("0 ms");
  });
});

describe("formatCount", () => {
  it("groups thousands by locale", () => {
    expect(formatCount("en", 16384)).toBe("16,384");
    expect(formatCount("pt", 16384)).toBe("16.384");
  });

  it("returns null for a missing count but formats zero", () => {
    expect(formatCount("en", undefined)).toBeNull();
    expect(formatCount("en", 0)).toBe("0");
  });
});

describe("formatRatio", () => {
  it("uses one decimal below ten percent, where rounding would hide the value", () => {
    expect(formatRatio("en", 0.017)).toBe("1.7");
  });

  it("uses whole numbers from ten percent up", () => {
    expect(formatRatio("en", 0.58)).toBe("58");
  });

  it("follows the locale decimal separator", () => {
    expect(formatRatio("pt", 0.017)).toBe("1,7");
  });
});
