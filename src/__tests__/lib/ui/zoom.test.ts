import { describe, expect, it } from "vitest";
import { FIT_VIEW, ZOOM_LIMITS, panBy, wheelFactor, zoomAt, type View } from "@/lib/ui/zoom";

function imagePointUnder(view: View, px: number, py: number) {
  return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
}

describe("zoomAt", () => {
  it("keeps the image point under the cursor where it was", () => {
    const view: View = { scale: 1.5, x: 40, y: -25 };
    const before = imagePointUnder(view, 120, -60);

    const after = imagePointUnder(zoomAt(view, 2, 120, -60), 120, -60);

    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("zooms around the centre when the cursor is at the origin", () => {
    expect(zoomAt(FIT_VIEW, 2, 0, 0)).toEqual({ scale: 2, x: 0, y: 0 });
  });

  it("clamps the scale to the limits", () => {
    expect(zoomAt(FIT_VIEW, 1000, 0, 0).scale).toBe(ZOOM_LIMITS.max);
    expect(zoomAt(FIT_VIEW, 0.0001, 0, 0).scale).toBe(ZOOM_LIMITS.min);
  });

  it("does not drift the image once the limit is reached", () => {
    const atMax = zoomAt(FIT_VIEW, 1000, 100, 100);

    expect(zoomAt(atMax, 2, 300, 300)).toEqual(atMax);
  });
});

describe("wheelFactor", () => {
  it("zooms in when scrolling up and out when scrolling down", () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1);
    expect(wheelFactor(100)).toBeLessThan(1);
    expect(wheelFactor(0)).toBe(1);
  });

  it("undoes itself when the wheel goes back by the same amount", () => {
    expect(wheelFactor(120) * wheelFactor(-120)).toBeCloseTo(1);
  });

  it("treats line-based wheels as larger steps than pixel-based ones", () => {
    expect(wheelFactor(-3, 1)).toBeGreaterThan(wheelFactor(-3, 0));
  });
});

describe("panBy", () => {
  it("moves the view without touching the scale", () => {
    expect(panBy({ scale: 2, x: 10, y: 10 }, 5, -3)).toEqual({ scale: 2, x: 15, y: 7 });
  });
});
