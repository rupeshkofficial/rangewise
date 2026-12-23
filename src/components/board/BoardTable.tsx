"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { BoardRow } from "@/lib/board";
import { usd } from "@/lib/format";
import TokenPair from "../TokenPair";
import { BeatChip, Sparkline } from "./Widgets";
import { useBoard } from "./useBoard";

type SortKey = "best" | "balanced" | "apr" | "vsHold" | "volume" | "move";

const SORTS: Record<SortKey, (r: BoardRow) => number> = {
  best: (r) => r.best?.beatHodlPct ?? -1,
  balanced: (r) => r.balanced.beatHodlPct,
  apr: (r) => r.lastWeek.feeAprPct,
  vsHold: (r) => r.lastWeek.netVsHodlUsd,
  volume: (r) => r.volume24hUsd,
  move: (r) => r.movePct,
};

const VERDICT = {
  good: { label: "Looks reasonable", c: "var(--good)" },
  caution: { label: "Use caution", c: "var(--warning)" },
  high: { label: "High risk", c: "var(--critical)" },
} as const;

function Th({
  k,
  sort,
  setSort,
  children,
}: {
  k: SortKey;
  sort: SortKey;
  setSort: (k: SortKey) => void;
  children: React.ReactNode;
}) {
  return (
    <th className="px-3 py-2.5 text-right font-normal">
      <button
        onClick={() => setSort(k)}
        className={`inline-flex items-center gap-1 hover:text-ink ${sort === k ? "text-ink" : ""}`}
        aria-pressed={sort === k}
      >
        {children}
        {sort === k && <span aria-hidden>↓</span>}
      </button>
    </th>
  );
}

export default function BoardTable() {
  const { board, error } = useBoard();
  const [sort, setSort] = useState<SortKey>("best");
  const [showStable, setShowStable] = useState(false);

  const rows = useMemo(() => {
    const rs = (board?.rows ?? []).filter((r) => showStable || !r.stable);
    return [...rs].sort((a, b) => SORTS[sort](b) - SORTS[sort](a));
  }, [board, sort, showStable]);
  const stableCount = board?.rows.filter((r) => r.stable).length ?? 0;

  if (error) return <p className="card p-6 text-sm text-ink-2">⚠ {error}. The board refreshes every 30 minutes; try again shortly.</p>;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <p className="text-sm text-ink-2">
          {board ? `${rows.length} pools` : "Scanning pools…"} · sorted by{" "}
          <span className="text-ink">{{ best: "best range", balanced: "balanced range", apr: "fee APR", vsHold: "last week vs holding", volume: "volume", move: "volatility" }[sort]}</span>
        </p>
        {stableCount > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-2">
            <input type="checkbox" checked={showStable} onChange={(e) => setShowStable(e.target.checked)} className="accent-[var(--accent)]" />
            Show {stableCount} pegged pairs
          </label>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="text-xs text-ink-3">
              <th className="px-4 py-2.5 text-left font-normal">Pool</th>
              <th className="px-3 py-2.5 text-left font-normal">7 days</th>
              <Th sort={sort} setSort={setSort} k="move">Typical move</Th>
              <Th sort={sort} setSort={setSort} k="apr">Fee APR (last wk)</Th>
              <Th sort={sort} setSort={setSort} k="vsHold">vs holding (last wk)</Th>
              <Th sort={sort} setSort={setSort} k="balanced">Balanced range</Th>
              <Th sort={sort} setSort={setSort} k="best">Best range found</Th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {!board &&
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-t border-line">
                  <td colSpan={8} className="px-4 py-4">
                    <div className="h-4 w-1/2 animate-pulse rounded bg-surface-2" />
                  </td>
                </tr>
              ))}
            {rows.map((r) => {
              const v = VERDICT[r.balanced.verdict];
              return (
                <tr key={r.address} className="border-t border-line transition hover:bg-surface-2">
                  <td className="px-4 py-3">
                    <Link href={`/pool/${r.address}`} className="flex items-center gap-3">
                      <TokenPair a={r.tokenA} b={r.tokenB} size={24} />
                      <span>
                        <span className="block font-medium">{r.pair}</span>
                        <span className="tabular block text-[11px] text-ink-3">
                          {r.feePct.toFixed(2)}% fee · {usd(r.tvlUsd, { compact: true })} liq
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <Sparkline data={r.spark} />
                  </td>
                  <td className="tabular px-3 py-3 text-right text-ink-2">±{r.movePct.toFixed(1)}%</td>
                  <td className="tabular px-3 py-3 text-right">
                    {r.lastWeek.feeAprPct.toFixed(0)}%
                    {r.aprTrap && (
                      <span className="ml-1.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium text-warning" title="High APR, but lost to holding">
                        TRAP
                      </span>
                    )}
                  </td>
                  <td className="tabular px-3 py-3 text-right" style={{ color: r.lastWeek.netVsHodlUsd >= 0 ? "var(--good)" : "var(--critical)" }}>
                    {r.lastWeek.netVsHodlUsd >= 0 ? "+" : "−"}
                    {usd(Math.abs(r.lastWeek.netVsHodlUsd))}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <span className="tabular">{r.balanced.beatHodlPct.toFixed(0)}%</span>
                    <span className="block text-[11px]" style={{ color: v.c }}>
                      {v.label}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    {r.best ? (
                      <>
                        <BeatChip pct={r.best.beatHodlPct} />
                        <span className="tabular block text-[11px] text-ink-3">
                          {r.best.lowerPct.toFixed(1)}% / +{r.best.upperPct.toFixed(1)}%
                        </span>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={
                        r.best
                          ? `/pool/${r.address}?usd=1000&lo=${r.best.lowerPct.toFixed(2)}&hi=${r.best.upperPct.toFixed(2)}&days=7`
                          : `/pool/${r.address}`
                      }
                      className="whitespace-nowrap rounded-lg bg-surface-2 px-3 py-1.5 text-xs hover:bg-line"
                    >
                      Plan →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
