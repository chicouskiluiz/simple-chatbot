import { describe, expect, it } from "vitest";
import { createProgressTracker, formatEta } from "@/lib/ui/progress";

describe("createProgressTracker", () => {
  it("reports the percentage rounded down and no estimate on the first event", () => {
    const track = createProgressTracker();

    expect(track(1, 30, 0)).toEqual({ percent: 3, etaSeconds: null });
  });

  it("estimates the remaining time from the pace since the first event", () => {
    const track = createProgressTracker();
    track(1, 30, 10_000);

    const report = track(11, 30, 15_000);

    expect(report.percent).toBe(36);
    expect(report.etaSeconds).toBeCloseTo(9.5);
  });

  it("does not count the time before the first step, which includes loading the models", () => {
    const track = createProgressTracker();
    track(0, 30, 0);

    expect(track(10, 30, 20_000).etaSeconds).toBeCloseTo(40);
  });

  it("only reaches 100% when the last step is done, and then has nothing left to estimate", () => {
    const track = createProgressTracker();
    track(1, 30, 0);

    expect(track(29, 30, 28_000).percent).toBe(96);
    expect(track(30, 30, 29_000)).toEqual({ percent: 100, etaSeconds: null });
  });

  it("gives no estimate while the step does not advance or the clock does not move", () => {
    const track = createProgressTracker();
    track(5, 30, 1_000);

    expect(track(5, 30, 2_000).etaSeconds).toBeNull();
    expect(track(6, 30, 1_000).etaSeconds).toBeNull();
  });

  it("guards against a zero maximum", () => {
    expect(createProgressTracker()(0, 0, 0)).toEqual({ percent: 0, etaSeconds: null });
  });

  it("starts over with a new tracker", () => {
    const first = createProgressTracker();
    first(1, 30, 0);
    first(15, 30, 14_000);

    expect(createProgressTracker()(2, 30, 99_000).etaSeconds).toBeNull();
  });

  it("takes a new baseline when a second sampler starts counting from the beginning", () => {
    const track = createProgressTracker();
    track(1, 30, 0);
    track(30, 30, 29_000);

    expect(track(1, 10, 60_000)).toEqual({ percent: 10, etaSeconds: null });
    expect(track(3, 10, 64_000).etaSeconds).toBe(14);
  });
});

describe("formatEta", () => {
  it("shows seconds under a minute, rounded up", () => {
    expect(formatEta(9.2)).toBe("10 s");
    expect(formatEta(59)).toBe("59 s");
  });

  it("shows minutes and zero-padded seconds from a minute on", () => {
    expect(formatEta(60)).toBe("1 min 00 s");
    expect(formatEta(125.4)).toBe("2 min 06 s");
  });

  it("never shows less than one second", () => {
    expect(formatEta(0)).toBe("1 s");
    expect(formatEta(0.2)).toBe("1 s");
  });
});
