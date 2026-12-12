"use client";

import { useMemo, useState } from "react";
import { pct } from "@/lib/format";
import { type GridCell, type GridMetric, type RangeGrid, robustBest } from "@/lib/rangeGrid";

const POS = "#338ced"; // beat holding
const NEG = "#eb6263"; // lost to holding
const MID = "#1b2029"; // neutral midpoint (between surface-1 and surface-2)

/** Diverging fill: neutral at the midpoint, deeper blue/red further away. Capped so text stays readable. */
function fill(t: number): string {
  const k = Math.max(-1, Math.min(1, t));
  const share = Math.round(Math.abs(k) * 72);
  if (share < 4) return MID;
  return `color-mix(in oklab, ${k > 0 ? POS : NEG} ${share}%, ${MID})`;
}

function fmtMetric(c: GridCell, m: GridMetric) {
  return m === "beat" ? pct(c.beatHodlPct, 0) : pct(c.medianNetVsHodlPct, 1, true);
}

export default function RangeFinder({
  grid,
  lowerPct,
  upperPct,
  onPick,
}: {
  grid: RangeGrid;
  lowerPct: number;
  upperPct: number;
  onPick: (lowerPct: number, upperPct: number) => void;
}) {
  const [metric, setMetric] = useState<GridMetric>("beat");
  const [hover, setHover] = useState<GridCell | null>(null);

  const best = useMemo(() => robustBest(grid, metric), [grid, metric]);
  // Scale for the colour: beat% is centred on 50%; the median on 0, scaled to the largest move in the grid.
  const scale = useMemo(() => {
    if (metric === "beat") return 50;
    let m = 0;
    for (const row of grid.cells) for (const c of row) if (c) m = Math.max(m, Math.abs(c.medianNetVsHodlPct));
    return m || 1;
  }, [grid, metric]);
  const t = (c: GridCell) => (metric === "beat" ? (c.beatHodlPct - 50) / scale : c.medianNetVsHodlPct / scale);

  // The grid cell closest to the range currently in the planner (in log-width terms).
  const near = useMemo(() => {
    const d = (a: number, b: number) => Math.abs(Math.log(1 + a / 100) - Math.log(1 + b / 100));
    const i = grid.lowers.reduce((bi, v, k) => (d(v, lowerPct) < d(grid.lowers[bi], lowerPct) ? k : bi), 0);
    const j = grid.uppers.reduce((bj, v, k) => (d(v, upperPct) < d(grid.uppers[bj], upperPct) ? k : bj), 0);
    const exact = Math.abs(grid.lowers[i] - lowerPct) < 0.01 && Math.abs(grid.uppers[j] - upperPct) < 0.01;
    return { i, j, exact };
  }, [grid, lowerPct, upperPct]);

  const shown = hover ?? best?.cell ?? null;
  const bestIsCurrent = best && Math.abs(best.cell.lowerPct - lowerPct) < 0.01 && Math.abs(best.cell.upperPct - upperPct) < 0.01;
  const windows = best?.cell.windows ?? 0;

  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">Find the range that held up best</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
            {grid.lowers.length * grid.uppers.length} ranges, each opened on every one of {windows} past days and held {grid.holdDays} days. Widths
            are sized to this pool&apos;s volatility (one typical {grid.holdDays}-day move is ±{pct(grid.sigmaPct, 1)}).
          </p>
        </div>
        <div className="flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label="Colour by">
          {(
            [
              ["beat", "How often it beat holding"],
              ["median", "Typical result vs holding"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setMetric(k)}
              aria-pressed={metric === k}
              className={`rounded-md px-2.5 py-1.5 ${metric === k ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {best && best.cell.beatHodlPct < 50 && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3 text-sm" style={{ borderLeft: "4px solid var(--warning)" }}>
          <div className="font-medium">
            <span aria-hidden className="mr-1.5 font-bold text-warning">!</span>No range here beat holding in most windows
          </div>
          <p className="tabular mt-0.5 text-ink-2">
            The best of all {grid.lowers.length * grid.uppers.length} won in only {pct(best.cell.beatHodlPct, 0)} of past {grid.holdDays}-day windows. On this pool,
            recently, simply holding the two tokens usually did better than providing liquidity. Try another holding period or another pool.
          </p>
        </div>
      )}

      {best && best.cell.beatHodlPct >= 50 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/5 p-3">
          <div className="text-sm">
            <span className="text-ink-2">Most robust range: </span>
            <b className="tabular font-semibold">
              {pct(best.cell.lowerPct, 1)} / {pct(best.cell.upperPct, 1, true)}
            </b>
            <span className="tabular text-ink-2">
              {" "}
              · beat holding in {pct(best.cell.beatHodlPct, 0)} of windows · typical {pct(best.cell.medianNetVsHodlPct, 2, true)} vs holding
            </span>
          </div>
          <button
            onClick={() => onPick(best.cell.lowerPct, best.cell.upperPct)}
            disabled={!!bestIsCurrent}
            className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {bestIsCurrent ? "In use ✓" : "Use this range"}
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_220px]">
        {/* Heatmap */}
        <div className="overflow-x-auto">
          <div className="min-w-[420px]">
            <div className="mb-1 pl-14 text-[11px] text-ink-3">Upper bound → wider</div>
            <div
              className="grid gap-[2px]"
              style={{ gridTemplateColumns: `52px repeat(${grid.uppers.length}, minmax(0, 1fr))` }}
              onMouseLeave={() => setHover(null)}
            >
              <div />
              {grid.uppers.map((u) => (
                <div key={u} className="tabular pb-1 text-center text-[10px] text-ink-3">
                  +{u.toFixed(u < 10 ? 1 : 0)}%
                </div>
              ))}
              {grid.cells.map((row, i) => (
                <Row key={i}>
                  <div className="tabular flex items-center justify-end pr-2 text-[10px] text-ink-3">
                    {grid.lowers[i].toFixed(grid.lowers[i] > -10 ? 1 : 0)}%
                  </div>
                  {row.map((c, j) => {
                    if (!c) return <div key={j} className="aspect-[4/3] rounded-[4px] bg-surface-2" />;
                    const isBest = best?.cell === c;
                    const isNear = near.i === i && near.j === j;
                    return (
                      <button
                        key={j}
                        onMouseEnter={() => setHover(c)}
                        onFocus={() => setHover(c)}
                        onClick={() => onPick(c.lowerPct, c.upperPct)}
                        aria-label={`Range ${pct(c.lowerPct, 1)} to ${pct(c.upperPct, 1, true)}: beat holding in ${pct(c.beatHodlPct, 0)} of windows, typical ${pct(c.medianNetVsHodlPct, 2, true)} vs holding`}
                        className={`tabular relative flex aspect-[4/3] items-center justify-center rounded-[4px] text-[10px] text-ink outline-none transition hover:ring-2 hover:ring-ink focus-visible:ring-2 focus-visible:ring-ink ${
                          isBest ? "ring-2 ring-accent" : isNear ? "ring-1 ring-ink-2" : ""
                        }`}
                        style={{ background: fill(t(c)) }}
                      >
                        {isBest && <span className="absolute left-0.5 top-0 text-[9px] text-ink">★</span>}
                        {fmtMetric(c, metric)}
                      </button>
                    );
                  })}
                </Row>
              ))}
            </div>
            <div className="mt-1 flex items-center justify-between pl-14 text-[11px] text-ink-3">
              <span>↑ tighter lower bound · wider ↓</span>
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm ring-2 ring-accent" /> ★ most robust
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-ink-2" /> {near.exact ? "your range" : "nearest to your range"}
                </span>
              </span>
            </div>
            {/* Colour key */}
            <div className="mt-2 flex items-center gap-2 pl-14 text-[11px] text-ink-3">
              <span>{metric === "beat" ? "Lost more often" : "Lost to holding"}</span>
              <span
                className="h-2 flex-1 rounded-full"
                style={{ background: `linear-gradient(90deg, ${fill(-1)}, ${fill(-0.5)}, ${MID}, ${fill(0.5)}, ${fill(1)})` }}
                aria-hidden
              />
              <span>{metric === "beat" ? "Beat holding more often" : "Beat holding"}</span>
            </div>
            <div className="tabular mt-0.5 flex justify-between pl-14 text-[10px] text-ink-3">
              <span>{metric === "beat" ? "0%" : pct(-scale, 1, true)}</span>
              <span>{metric === "beat" ? "50%" : "0%"}</span>
              <span>{metric === "beat" ? "100%" : pct(scale, 1, true)}</span>
            </div>
          </div>
        </div>

        {/* Detail of the hovered (or best) cell */}
        {shown && (
          <div className="rounded-xl border border-line bg-bg p-3 text-sm">
            <div className="text-xs text-ink-3">{hover ? "Hovered range" : best && best.cell.beatHodlPct >= 50 ? "Most robust range" : "Best in this grid"}</div>
            <div className="tabular mt-0.5 font-semibold">
              {pct(shown.lowerPct, 1)} / {pct(shown.upperPct, 1, true)}
            </div>
            <dl className="tabular mt-2 space-y-1 text-xs">
              <Item k="Beat holding" v={`${pct(shown.beatHodlPct, 0)} of ${shown.windows}`} />
              <Item k="Typical vs holding" v={pct(shown.medianNetVsHodlPct, 2, true)} />
              <Item k="Worst window" v={pct(shown.worstNetVsHodlPct, 2, true)} />
              <Item k="Typical fee APR" v={pct(shown.medianFeeAprPct, 0)} />
              <Item k="Typical time in range" v={pct(shown.medianTimeInRangePct, 0)} />
            </dl>
            <button
              onClick={() => onPick(shown.lowerPct, shown.upperPct)}
              className="mt-3 w-full rounded-lg border border-line px-3 py-1.5 text-xs text-ink-2 transition hover:border-accent hover:text-ink"
            >
              Plan with this range
            </button>
          </div>
        )}
      </div>

      <p className="mt-3 text-xs leading-relaxed text-ink-3">
        The star goes to the range whose neighbours also did well, so one lucky cell can&apos;t win. Click any cell to load it into the planner.
        Past windows overlap and markets change: treat this as evidence, not a forecast.
      </p>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-ink-3">{k}</dt>
      <dd className="text-ink">{v}</dd>
    </div>
  );
}
