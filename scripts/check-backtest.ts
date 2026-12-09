// End-to-end check of the planner on a live pool.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/check-backtest.ts [pool]
import { fillHourlyGaps, rollingWindows, runBacktest, suggestRanges, verdictFor } from "../src/lib/backtest";
import { loadPoolBundle } from "../src/lib/poolBundle";

async function main() {
  const address = process.argv[2] ?? "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
  const t0 = Date.now();
  const b = await loadPoolBundle(address);
  console.log(`loaded ${b.name} in ${Date.now() - t0}ms; ${b.candles.length} candles, ${b.segments.length} segments`);
  console.log("chain", b.chain);
  console.log("verification", b.verification);
  console.log("risk", b.risk);

  const { candles, gapHours } = fillHourlyGaps(b.candles);
  const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
  const days = 30;
  const start = Math.max(0, candles.length - days * 24);
  console.log("gap hours", gapHours, "first", new Date(candles[start].t * 1000).toISOString());

  // Sanity: a full-range-like position should earn roughly (pool fees) * (our share of liquidity).
  for (const [lo, hi] of [[-90, 900], [-20, 25], [-10, 10], [-3, 3]]) {
    const r = runBacktest(candles, model, { lowerPct: lo, upperPct: hi, depositUsd: 1000 }, start, candles.length, false)!;
    console.log(
      `range ${lo}%..+${hi}%: fees $${r.feesUsd.toFixed(2)} (APR ${r.feeAprPct.toFixed(1)}%), IL ${r.ilPct.toFixed(2)}%, ` +
        `net vs HODL $${r.netVsHodlUsd.toFixed(2)}, pnl ${r.pnlPct.toFixed(2)}%, in range ${r.timeInRangePct.toFixed(0)}%, share ${(r.avgPoolShare * 1e6).toFixed(2)}ppm`,
    );
  }
  for (const s of suggestRanges(candles.slice(start), 7)) {
    const roll = rollingWindows(candles, model, { lowerPct: s.lowerPct, upperPct: s.upperPct, depositUsd: 1000 }, 7);
    console.log(s.key, s.lowerPct.toFixed(1), s.upperPct.toFixed(1), roll && {
      windows: roll.windows, beat: roll.beatHodlPct.toFixed(0), median: roll.medianNetVsHodlPct.toFixed(2), worst: roll.worstNetVsHodlPct.toFixed(2), apr: roll.medianFeeAprPct.toFixed(1), inRange: roll.medianTimeInRangePct.toFixed(0),
    }, verdictFor(roll).headline);
  }
  // Pool-level fee APR from CoinGecko 24h volume vs TVL, for comparison.
  const poolFees24 = b.volume24hUsd * b.chain.feeRate * (1 - b.chain.protocolFeeRate);
  console.log("pool-level fee APR (24h vol / TVL):", ((poolFees24 * 365) / b.tvlUsd * 100).toFixed(1) + "%");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
