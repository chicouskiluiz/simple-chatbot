export const BOTTOM_THRESHOLD = 80;

export interface ScrollPosition {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export function distanceFromBottom(position: ScrollPosition): number {
  const distance = position.scrollHeight - position.scrollTop - position.clientHeight;
  return distance > 0 ? distance : 0;
}

export function isAtBottom(position: ScrollPosition, threshold = BOTTOM_THRESHOLD): boolean {
  return distanceFromBottom(position) < threshold;
}

export function nextPinned(
  pinned: boolean,
  position: ScrollPosition,
  previousTop: number,
  threshold = BOTTOM_THRESHOLD,
): boolean {
  if (isAtBottom(position, threshold)) return true;
  if (position.scrollTop < previousTop) return false;
  return pinned;
}
