"use client";

import Link from "next/link";
import type { HeroReplay as Hero } from "@/lib/board";
import { usd } from "@/lib/format";
import HeroReplay from "./HeroReplay";
import { useBoard } from "./useBoard";

/** Diverging fill for "% of weeks that beat holding": red below 50, blue above. */
function cellFill(v: number | null): string {
  if (v == null) return "var(--surface-2)";
  const t = Math.max(-1, Math.min(1, (v - 50) / 50));
  const share = Math.round(Math.abs(t) * 80);
  if (share < 5) return "var(--surface-2)";
  return `color-mix(in oklab, ${t > 0 ? "#2563eb" : "#dc2626"} ${share}%, #f2f3f5)`;
}

export function MiniHeatmap({ grid, cell = 22, labels = true }: { grid: Hero["grid"]; cell?: number; labels?: boolean }) {
  return (
    <div className="inline-block">
      {labels && <div className="mb-1 pl-9 text-[10px] text-ink-3">upper bound → wider</div>}
      <div className="flex">
        {labels && (
          <div className="mr-1 flex w-8 flex-col justify-around text-right text-[9px] text-ink-3">
            {grid.lowers.map((l, i) => (i % 3 === 0 ? <span key={i}>{l}%</span> : <span key={i}>&nbsp;</span>))}
          </div>
        )}
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${grid.uppers.length}, ${cell}px)` }}>
          {grid.beat.map((row, i) =>
            row.map((v, j) => {
              const best = grid.best[0] === i && grid.best[1] === j;
              return (
                <div
                  key={`${i}-${j}`}
                  title={v == null ? undefined : `${grid.lowers[i]}% / +${grid.uppers[j]}%: beat holding ${v}% of weeks`}
                  className={`relative rounded-[4px] ${best ? "ring-2 ring-ink ring-offset-1 ring-offset-surface-1" : ""}`}
                  style={{ height: cell * 0.75, background: cellFill(v) }}
                >
                  {best && <span className="absolute inset-0 grid place-items-center text-[10px] text-white">★</span>}
                </div>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}

/** Hero visual: the live replay in front, the range finder grid tilted behind it, a proof chip in front. */
export function HeroStack() {
  const { board } = useBoard();
  const hero = board?.hero;
  return (
    <div className="relative mx-auto w-full max-w-[560px] lg:mt-4">
      {hero && (
        <div className="card absolute -right-10 -top-28 hidden w-[300px] rotate-[6deg] p-4 xl:block" aria-hidden>
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-medium text-ink">Range finder · 100 ranges</span>
            <span className="text-ink-3">{hero.pair}</span>
          </div>
          <MiniHeatmap grid={hero.grid} cell={22} labels={false} />
        </div>
      )}
      <div className="relative">
        <HeroReplay />
      </div>
      {board && (
        <div className="card absolute -bottom-14 -left-8 hidden items-center gap-3 px-4 py-3 md:flex">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-good text-sm font-bold text-white" aria-hidden>
            ✓
          </span>
          <div>
            <div className="text-sm font-semibold">{board.stats.positionsVerified.toLocaleString("en-US")} LP positions</div>
            <div className="text-[11px] text-ink-3">matched on Solana, to 0.000%</div>
          </div>
        </div>
      )}
      <p className="font-hand pointer-events-none absolute -bottom-20 right-2 hidden rotate-[-3deg] text-xl text-accent md:block" aria-hidden>
        ↖ the best range, replayed hour by hour
      </p>
    </div>
  );
}

/** Section 02's live widget: the hero pool's full range finder grid. */
export function FinderWidget() {
  const { board } = useBoard();
  const hero = board?.hero;
  if (!hero) return <div className="h-72 animate-pulse rounded-xl bg-surface-2" />;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{hero.pair} · % of past weeks each range beat holding</span>
        <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11px] text-ink-2">★ most robust: {hero.beatHodlPct.toFixed(0)}%</span>
      </div>
      <div className="overflow-x-auto">
        <MiniHeatmap grid={hero.grid} cell={30} />
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-ink-3">
        <span>lost more often</span>
        <span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${cellFill(0)}, ${cellFill(50)}, ${cellFill(100)})` }} />
        <span>beat holding more often</span>
      </div>
    </div>
  );
}

/** Section 03's live widget: this week's APR traps and the clearest "just hold" pools. */
export function HoldWidget() {
  const { board } = useBoard();
  if (!board) return <div className="h-72 animate-pulse rounded-xl bg-surface-2" />;
  const movers = board.rows.filter((r) => !r.stable && r.best);
  const traps = movers.filter((r) => r.aprTrap);
  const hold = [...movers].reverse().filter((r) => r.best!.beatHodlPct < 55).slice(0, 3);
  return (
    <div className="space-y-3">
      {traps.slice(0, 2).map((r) => (
        <Link key={r.address} href={`/pool/${r.address}`} className="block rounded-xl border border-warning/30 bg-warning/5 p-4 transition hover:border-warning/60">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{r.pair}</span>
            <span className="rounded-md bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">⚠ APR TRAP</span>
          </div>
          <div className="mt-2 flex items-end gap-6">
            <div>
              <div className="text-3xl font-semibold tracking-tight">{r.lastWeek.feeAprPct.toFixed(0)}%</div>
              <div className="text-[11px] text-ink-3">fee APR last week</div>
            </div>
            <div>
              <div className="text-3xl font-semibold tracking-tight text-critical">
                −{usd(Math.abs(r.lastWeek.netVsHodlUsd))}
              </div>
              <div className="text-[11px] text-ink-3">vs just holding, on $1,000</div>
            </div>
          </div>
        </Link>
      ))}
      {hold.map((r) => (
        <Link key={r.address} href={`/pool/${r.address}`} className="flex items-center justify-between rounded-xl border border-line p-3.5 transition hover:bg-surface-2">
          <span className="text-sm font-medium">{r.pair}</span>
          <span className="text-xs text-ink-2">
            best range won only <b className="text-critical">{r.best!.beatHodlPct.toFixed(0)}%</b> of weeks → just hold
          </span>
        </Link>
      ))}
      {!traps.length && !hold.length && <p className="text-sm text-ink-2">No traps in today&apos;s scan. A calm week for LPs.</p>}
    </div>
  );
}

/** Section 01's live widget: the top of today's board. */
export function BoardWidget() {
  const { board } = useBoard();
  if (!board) return <div className="h-72 animate-pulse rounded-xl bg-surface-2" />;
  const top = board.rows.filter((r) => !r.stable && r.best).slice(0, 5);
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="flex items-center justify-between bg-surface-2/60 px-4 py-2 text-[11px] text-ink-3">
        <span>Pool</span>
        <span>Best range · beat holding</span>
      </div>
      {top.map((r, i) => (
        <Link
          key={r.address}
          href={`/pool/${r.address}?usd=1000&lo=${r.best!.lowerPct.toFixed(2)}&hi=${r.best!.upperPct.toFixed(2)}&days=7`}
          className="flex items-center justify-between border-t border-line px-4 py-3 text-sm transition hover:bg-surface-2"
        >
          <span className="flex items-center gap-3">
            <span className="tabular w-4 text-xs text-ink-3">{i + 1}</span>
            <span className="font-medium">{r.pair}</span>
          </span>
          <span className="flex items-center gap-3">
            <span className="tabular text-xs text-ink-3">
              {r.best!.lowerPct.toFixed(1)}% / +{r.best!.upperPct.toFixed(1)}%
            </span>
            <span className="tabular w-12 rounded-md bg-good/10 px-2 py-0.5 text-center text-xs font-semibold text-good">
              {r.best!.beatHodlPct.toFixed(0)}%
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export function LiveStat({ k, pick }: { k: string; pick: "pools" | "ranges" | "weeks" | "positions" }) {
  const { board } = useBoard();
  const s = board?.stats;
  const v = s ? { pools: s.pools, ranges: s.rangesTested, weeks: s.windowsReplayed, positions: s.positionsVerified }[pick] : null;
  return (
    <div>
      <div className="tabular text-2xl font-semibold tracking-tight">
        {v == null ? <span className="inline-block h-7 w-14 animate-pulse rounded bg-surface-2" /> : v.toLocaleString("en-US")}
      </div>
      <div className="text-[11px] text-ink-3">{k}</div>
    </div>
  );
}
