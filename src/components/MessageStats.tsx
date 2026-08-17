"use client";

import { useEffect, useState } from "react";
import { useLocale, useT, type Translate } from "@/lib/i18n";
import type { ChatStats } from "@/lib/ollama";

const PANEL_WIDTH = 264;
/** Altura estimada do painel: decide se ele ainda cabe abaixo do ícone. */
const PANEL_HEIGHT = 240;

/** Nanossegundos → `840 ms` / `1,59 s`. */
function formatDuration(locale: string, ns: number | undefined) {
  if (ns == null) return null;
  const ms = ns / 1e6;
  if (ms < 1000) return `${Math.round(ms).toLocaleString(locale)} ms`;
  return `${(ms / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} s`;
}

function formatCount(locale: string, count: number | undefined) {
  return count == null ? null : count.toLocaleString(locale);
}

/** Tokens por segundo da geração — a medida que diz se o modelo está rápido. */
function formatSpeed(locale: string, t: Translate, stats: ChatStats) {
  if (!stats.evalCount || !stats.evalDuration) return null;
  const perSecond = stats.evalCount / (stats.evalDuration / 1e9);
  return t("stats.tokensPerSecond", {
    value: perSecond.toLocaleString(locale, { maximumFractionDigits: 1 }),
  });
}

interface Anchor {
  left: number;
  top: number;
  below: boolean;
}

export function MessageStats({ stats }: { stats: ChatStats }) {
  const t = useT();
  const { locale } = useLocale();
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  // Rolar a lista deixaria o painel parado no lugar errado, já que ele é `fixed`.
  useEffect(() => {
    if (!anchor) return;
    const close = () => setAnchor(null);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [anchor]);

  const open = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    // Abre para baixo, onde costuma haver espaço vazio, em vez de cobrir a resposta.
    const below = window.innerHeight - rect.bottom > PANEL_HEIGHT;
    setAnchor({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 8)),
      top: below ? rect.bottom + 8 : rect.top - 8,
      below,
    });
  };

  const speed = formatSpeed(locale, t, stats);
  const rows: Array<[string, string]> = [];
  const push = (label: string, value: string | null) => {
    if (value) rows.push([label, value]);
  };

  push(t("stats.tokensIn"), formatCount(locale, stats.promptEvalCount));
  push(t("stats.tokensOut"), formatCount(locale, stats.evalCount));
  push(t("stats.promptEval"), formatDuration(locale, stats.promptEvalDuration));
  push(t("stats.eval"), formatDuration(locale, stats.evalDuration));
  push(t("stats.load"), formatDuration(locale, stats.loadDuration));
  push(t("stats.total"), formatDuration(locale, stats.totalDuration));
  push(t("stats.reason"), stats.doneReason ?? null);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={t("stats.show")}
        title={t("stats.show")}
        onMouseEnter={(e) => open(e.currentTarget)}
        onMouseLeave={() => setAnchor(null)}
        onFocus={(e) => open(e.currentTarget)}
        onBlur={() => setAnchor(null)}
        className="rounded p-1 text-xs text-zinc-600 transition hover:text-zinc-300 focus-visible:text-zinc-300 focus-visible:outline-none"
      >
        ⓘ
      </button>

      {anchor && (
        <div
          role="tooltip"
          // `fixed` para o painel não ser cortado pela lista de mensagens, que tem overflow.
          style={{
            left: anchor.left,
            top: anchor.top,
            width: PANEL_WIDTH,
            transform: anchor.below ? undefined : "translateY(-100%)",
          }}
          className="pointer-events-none fixed z-50 rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-xs shadow-2xl"
        >
          <p className="font-medium text-zinc-300">{t("stats.title")}</p>

          {speed && <p className="mt-1 text-base font-semibold text-zinc-100">{speed}</p>}

          <dl className="mt-2 space-y-1">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-zinc-500">{label}</dt>
                <dd className="font-mono text-zinc-300">{value}</dd>
              </div>
            ))}
          </dl>

          {stats.model && (
            <p className="mt-2 truncate border-t border-zinc-800 pt-2 font-mono text-zinc-500">
              {stats.model}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
