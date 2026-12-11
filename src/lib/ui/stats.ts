import type { ChatStats } from "../ollama/client";

export interface ContextUsage {
  used: number;
  total: number;
  ratio: number;
}

export function contextUsage(stats: ChatStats): ContextUsage | null {
  if (!stats.contextWindow) return null;
  const used = (stats.promptEvalCount ?? 0) + (stats.evalCount ?? 0);
  if (!used) return null;
  return { used, total: stats.contextWindow, ratio: used / stats.contextWindow };
}

export function tokensPerSecond(stats: ChatStats): number | null {
  if (!stats.evalCount || !stats.evalDuration) return null;
  return stats.evalCount / (stats.evalDuration / 1e9);
}

export function formatDuration(locale: string, ns: number | undefined): string | null {
  if (ns == null) return null;
  const ms = ns / 1e6;
  if (ms < 1000) return `${Math.round(ms).toLocaleString(locale)} ms`;
  return `${(ms / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} s`;
}

export function formatCount(locale: string, count: number | undefined): string | null {
  return count == null ? null : count.toLocaleString(locale);
}

export function formatRatio(locale: string, ratio: number): string {
  return (ratio * 100).toLocaleString(locale, {
    maximumFractionDigits: ratio < 0.1 ? 1 : 0,
  });
}
