// A small, cacheable summary of a pool for link previews and page metadata:
// the default plan (balanced range, 7-day hold) and the range finder's most robust range.
import "server-only";
import { cacheLife } from "next/cache";
import { fillHourlyGaps, rollingWindows, suggestRanges, verdictFor, type Verdict } from "./backtest";
import { getPool } from "./coingecko";
import { loadPoolBundle } from "./poolBundle";
import { rangeGrid, robustBest } from "./rangeGrid";
import { fetchWhirlpool, getConnection } from "./whirlpool";

export const SNAPSHOT_HOLD_DAYS = 7;
const SNAPSHOT_DEPOSIT = 1000;

export interface PoolSnapshot {
  pair: string;
  feePct: number;
  tvlUsd: number;
  volume24hUsd: number;
  verdict: Verdict;
  headline: string;
  balanced: { lowerPct: number; upperPct: number; beatHodlPct: number } | null;
  best: { lowerPct: number; upperPct: number; beatHodlPct: number; medianNetVsHodlPct: number } | null;
}

export async function getPoolSnapshot(address: string): Promise<PoolSnapshot> {
  "use cache";
  cacheLife("hours");
  const b = await loadPoolBundle(address);
  const { candles } = fillHourlyGaps(b.candles);
  const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
  const holdDays = Math.max(1, Math.min(SNAPSHOT_HOLD_DAYS, Math.floor(candles.length / 24) - 3));
  const bal = suggestRanges(candles.slice(-30 * 24), holdDays)[1];
  const roll = rollingWindows(candles, model, { lowerPct: bal.lowerPct, upperPct: bal.upperPct, depositUsd: SNAPSHOT_DEPOSIT }, holdDays);
  const v = verdictFor(roll);
  const top = robustBest(rangeGrid(candles, model, SNAPSHOT_DEPOSIT, holdDays), "beat");
  return {
    pair: `${b.tokenA.symbol}/${b.tokenB.symbol}`,
    feePct: b.chain.feeRate * 100,
    tvlUsd: b.tvlUsd,
    volume24hUsd: b.volume24hUsd,
    verdict: v.verdict,
    headline: v.headline,
    balanced: roll ? { lowerPct: bal.lowerPct, upperPct: bal.upperPct, beatHodlPct: roll.beatHodlPct } : null,
    best: top
      ? {
          lowerPct: top.cell.lowerPct,
          upperPct: top.cell.upperPct,
          beatHodlPct: top.cell.beatHodlPct,
          medianNetVsHodlPct: top.cell.medianNetVsHodlPct,
        }
      : null,
  };
}

/** Pair name for page titles: CoinGecko symbols in the pool's on-chain order. */
export async function getPoolTitle(address: string): Promise<string | null> {
  "use cache";
  cacheLife("hours");
  try {
    const [p, w] = await Promise.all([getPool(address), fetchWhirlpool(getConnection(), address).catch(() => null)]);
    if (!p.base || !p.quote) return p.name;
    // Same orientation as the planner: the Whirlpool's token A first.
    const aFirst = !w || w.mintA === p.base.address;
    return aFirst ? `${p.base.symbol}/${p.quote.symbol}` : `${p.quote.symbol}/${p.base.symbol}`;
  } catch {
    return null;
  }
}
