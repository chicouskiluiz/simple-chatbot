export interface ProgressReport {
  percent: number;
  etaSeconds: number | null;
}

export type ProgressTracker = (value: number, max: number, now: number) => ProgressReport;

export function createProgressTracker(): ProgressTracker {
  let baseline: { value: number; at: number } | null = null;
  let last = -Infinity;

  return (value, max, now) => {
    const percent = max > 0 ? Math.min(100, Math.floor((value / max) * 100)) : 0;
    if (baseline === null || value < last) baseline = { value, at: now };
    last = value;

    const stepsDone = value - baseline.value;
    const elapsed = now - baseline.at;
    if (value >= max || stepsDone <= 0 || elapsed <= 0) return { percent, etaSeconds: null };

    return { percent, etaSeconds: ((max - value) * elapsed) / stepsDone / 1000 };
  };
}

export function formatEta(seconds: number): string {
  const total = Math.max(1, Math.ceil(seconds));
  if (total < 60) return `${total} s`;
  return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, "0")} s`;
}
