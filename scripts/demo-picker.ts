// Ranks the top Orca pools by how well they show RangeWise's story today:
// an APR trap on the balanced range, and a range-finder pick that clearly beats holding.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/demo-picker.ts [holdDays]
import { fillHourlyGaps, rollingWindows, runBacktest, suggestRanges, verdictFor } from "../src/lib/backtest";
import { getTopOrcaPools } from "../src/lib/coingecko";
import { loadPoolBundle } from "../src/lib/poolBundle";
import { holdSigma, rangeGrid, robustBest } from "../src/lib/rangeGrid";

async function main() {
  const holdDays = Number(process.argv[2] ?? 7);
  const pools = (await getTopOrcaPools(1)).filter((p) => p.tvlUsd > 100_000).slice(0, 15);
  const rows: Array<Record<string, string | number>> = [];
  for (const p of pools) {
    try {
      const b = await loadPoolBundle(p.address);
      const { candles } = fillHourlyGaps(b.candles);
      if (candles.length < (holdDays + 4) * 24) continue;
      // Skip stable pairs: they always "win" but make a dull demo.
      const sigmaPct = (Math.exp(holdSigma(candles, holdDays)) - 1) * 100;
      if (sigmaPct < 2) continue;
      const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
      const bal = suggestRanges(candles.slice(-30 * 24), holdDays)[1];
      const strat = { lowerPct: bal.lowerPct, upperPct: bal.upperPct, depositUsd: 1000 };
      const n = candles.length;
      const last = runBacktest(candles, model, strat, n - holdDays * 24, n, false)!;
      const roll = rollingWindows(candles, model, strat, holdDays)!;
      const best = robustBest(rangeGrid(candles, model, 1000, holdDays), "beat")!;
      const trap = last.feeAprPct > 50 && last.netVsHodlUsd < 0;
      const lift = best.cell.beatHodlPct - roll.beatHodlPct;
      // Score: a trap today, a finder pick that wins often, and a big jump from the default.
      const score = (trap ? 40 : 0) + Math.max(0, best.cell.beatHodlPct - 50) + Math.max(0, lift) * 0.5;
      rows.push({
        pool: `${b.tokenA.symbol}/${b.tokenB.symbol}`,
        address: p.address,
        aprTrap: trap ? "YES" : "-",
        feeApr: last.feeAprPct.toFixed(0) + "%",
        lastWeekVsHold: "$" + last.netVsHodlUsd.toFixed(2),
        balancedBeat: roll.beatHodlPct.toFixed(0) + "%",
        verdict: verdictFor(roll).verdict,
        move1Sigma: "±" + sigmaPct.toFixed(1) + "%",
        finderRange: `${best.cell.lowerPct.toFixed(1)} / +${best.cell.upperPct.toFixed(1)}`,
        finderBeat: best.cell.beatHodlPct.toFixed(0) + "%",
        score: Math.round(score),
      });
    } catch (e) {
      console.error(p.name, (e as Error).message);
    }
  }
  rows.sort((a, b) => Number(b.score) - Number(a.score));
  console.table(rows);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
