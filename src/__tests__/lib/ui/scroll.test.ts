import { describe, expect, it } from "vitest";
import { BOTTOM_THRESHOLD, distanceFromBottom, isAtBottom, nextPinned } from "@/lib/ui/scroll";

function position(scrollTop: number, scrollHeight = 10000, clientHeight = 1000) {
  return { scrollTop, scrollHeight, clientHeight };
}

const BOTTOM = 9000;

describe("distanceFromBottom", () => {
  it("measures how far the bottom still is", () => {
    expect(distanceFromBottom(position(BOTTOM))).toBe(0);
    expect(distanceFromBottom(position(BOTTOM - 250))).toBe(250);
  });

  it("never goes negative when the browser overshoots", () => {
    expect(distanceFromBottom(position(BOTTOM + 40))).toBe(0);
  });
});

describe("isAtBottom", () => {
  it("allows a small gap", () => {
    expect(isAtBottom(position(BOTTOM - BOTTOM_THRESHOLD + 1))).toBe(true);
    expect(isAtBottom(position(BOTTOM - BOTTOM_THRESHOLD))).toBe(false);
  });
});

describe("nextPinned", () => {
  it("pins whenever the bottom is reached", () => {
    expect(nextPinned(false, position(BOTTOM), 0)).toBe(true);
  });

  it("unpins when the user scrolls up and away", () => {
    expect(nextPinned(true, position(BOTTOM - 900), BOTTOM)).toBe(false);
  });

  it("stays pinned while streaming content outruns the scroll", () => {
    const growing = { scrollTop: 9000, scrollHeight: 12000, clientHeight: 1000 };

    expect(distanceFromBottom(growing)).toBe(2000);
    expect(nextPinned(true, growing, 8000)).toBe(true);
  });

  it("stays pinned when shrinking content drags the position back", () => {
    const clamped = { scrollTop: 4000, scrollHeight: 5000, clientHeight: 1000 };

    expect(nextPinned(true, clamped, 9000)).toBe(true);
  });

  it("survives the sub-pixel drift a reflow leaves behind", () => {
    expect(nextPinned(true, position(BOTTOM - 2), BOTTOM)).toBe(true);
  });

  it("keeps a released pin released until the bottom comes back", () => {
    expect(nextPinned(false, position(BOTTOM - 900), BOTTOM - 1500)).toBe(false);
    expect(nextPinned(false, position(BOTTOM - 100), BOTTOM - 900)).toBe(false);
    expect(nextPinned(false, position(BOTTOM - 10), BOTTOM - 100)).toBe(true);
  });

  it("does not re-pin on a downward move that stops short of the bottom", () => {
    expect(nextPinned(false, position(BOTTOM - 400), BOTTOM - 800)).toBe(false);
  });
});

describe("the streaming trace that used to break the pin", () => {
  const frames = [
    { scrollTop: 8714, scrollHeight: 9795, clientHeight: 1081 },
    { scrollTop: 9809, scrollHeight: 12116, clientHeight: 1081 },
    { scrollTop: 10833, scrollHeight: 12116, clientHeight: 1081 },
    { scrollTop: 10944, scrollHeight: 12116, clientHeight: 1081 },
    { scrollTop: 11007, scrollHeight: 12116, clientHeight: 1081 },
    { scrollTop: 11035, scrollHeight: 12116, clientHeight: 1081 },
  ];

  it("holds the pin through every frame", () => {
    let pinned = true;
    let previousTop = frames[0].scrollTop;

    for (const frame of frames) {
      pinned = nextPinned(pinned, frame, previousTop);
      previousTop = frame.scrollTop;
    }

    expect(pinned).toBe(true);
  });

  it("shows the distance alone would have dropped it", () => {
    expect(frames.some((frame) => !isAtBottom(frame))).toBe(true);
  });
});
