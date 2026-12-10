// Range finder: replays a grid of lower × upper bounds across every past window.
import { hourlyVolatility, rollingWindows, type CandleIn, type PoolModel } from "./backtest";

/** Range widths on each side, in standard deviations of the price move over the holding period. */
export const GRID_SIGMAS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
/** Log-width cap, same as the suggested ranges, so lower bounds stay well above zero. */
const MAX_LOG_WIDTH = 2.5;

export type GridMetric = "beat" | "median";

export interface GridCell {
  /** Row: lower-bound index (0 = tightest). */
  i: number;
  /** Column: upper-bound index (0 = tightest). */
  j: number;
  lowerPct: number;
  upperPct: number;
  windows: number;
  beatHodlPct: number;
  medianNetVsHodlPct: number;
  worstNetVsHodlPct: number;
  medianFeeAprPct: number;
  medianTimeInRangePct: number;
}

export interface RangeGrid {
  holdDays: number;
  sigmaPct: number;
  lowers: number[];
  uppers: number[];
  cells: (GridCell | null)[][];
}

/** One standard deviation of the log price move over `holdDays`, from the last 30 days of candles. */
export function holdSigma(candles: CandleIn[], holdDays: number): number {
  return hourlyVolatility(candles.slice(-30 * 24)) * Math.sqrt(holdDays * 24);
}

export function rangeGrid(candles: CandleIn[], model: PoolModel, depositUsd: number, holdDays: number): RangeGrid {
  const sigma = holdSigma(candles, holdDays);
  const widths = GRID_SIGMAS.map((k) => Math.min(k * sigma, MAX_LOG_WIDTH));
  const lowers = widths.map((w) => (Math.exp(-w) - 1) * 100);
  const uppers = widths.map((w) => (Math.exp(w) - 1) * 100);
  const cells = lowers.map((lowerPct, i) =>
    uppers.map((upperPct, j) => {
      const s = rollingWindows(candles, model, { lowerPct, upperPct, depositUsd }, holdDays);
      if (!s) return null;
      return {
        i,
        j,
        lowerPct,
        upperPct,
        windows: s.windows,
        beatHodlPct: s.beatHodlPct,
        medianNetVsHodlPct: s.medianNetVsHodlPct,
        worstNetVsHodlPct: s.worstNetVsHodlPct,
        medianFeeAprPct: s.medianFeeAprPct,
        medianTimeInRangePct: s.medianTimeInRangePct,
      };
    }),
  );
  return { holdDays, sigmaPct: (Math.exp(sigma) - 1) * 100, lowers, uppers, cells };
}

export const metricValue = (c: GridCell, m: GridMetric) => (m === "beat" ? c.beatHodlPct : c.medianNetVsHodlPct);

/**
 * The most robust cell: highest average of the metric over the cell and its neighbours,
 * so a single lucky cell surrounded by poor ones does not win. Ties go to the better median.
 */
export function robustBest(grid: RangeGrid, metric: GridMetric): { cell: GridCell; score: number } | null {
  let best: { cell: GridCell; score: number; tie: number } | null = null;
  const n = grid.cells.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < grid.cells[i].length; j++) {
      const c = grid.cells[i][j];
      if (!c) continue;
      let sum = 0;
      let cnt = 0;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const nb = grid.cells[i + di]?.[j + dj];
          if (nb) {
            sum += metricValue(nb, metric);
            cnt++;
          }
        }
      }
      const score = sum / cnt;
      const tie = c.medianNetVsHodlPct;
      if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) <= 1e-9 && tie > best.tie)) best = { cell: c, score, tie };
    }
  }
  return best && { cell: best.cell, score: best.score };
}
