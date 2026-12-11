export interface View {
  scale: number;
  x: number;
  y: number;
}

export const FIT_VIEW: View = { scale: 1, x: 0, y: 0 };

export const ZOOM_LIMITS = { min: 0.25, max: 8 };

const WHEEL_SENSITIVITY = 0.002;
const LINE_HEIGHT_PX = 16;

export function wheelFactor(deltaY: number, deltaMode = 0): number {
  const pixels = deltaMode === 1 ? deltaY * LINE_HEIGHT_PX : deltaY;
  return Math.exp(-pixels * WHEEL_SENSITIVITY);
}

export function zoomAt(view: View, factor: number, px: number, py: number): View {
  const scale = Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, view.scale * factor));
  const ratio = scale / view.scale;
  return {
    scale,
    x: px - (px - view.x) * ratio,
    y: py - (py - view.y) * ratio,
  };
}

export function panBy(view: View, dx: number, dy: number): View {
  return { ...view, x: view.x + dx, y: view.y + dy };
}
