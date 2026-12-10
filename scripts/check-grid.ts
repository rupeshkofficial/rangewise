// Times the range-finder grid on a live pool and prints its best cells.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/check-grid.ts [pool] [holdDays]
import { fillHourlyGaps } from "../src/lib/backtest";
import { loadPoolBundle } from "../src/lib/poolBundle";
import { rangeGrid, robustBest } from "../src/lib/rangeGrid";

async function main() {
  const address = process.argv[2] ?? "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
  const holdDays = Number(process.argv[3] ?? 7);
  const b = await loadPoolBundle(address);
  const { candles } = fillHourlyGaps(b.candles);
  const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
  const t0 = performance.now();
  const g = rangeGrid(candles, model, 1000, holdDays);
  console.log(`${b.name}: grid ${g.lowers.length}x${g.uppers.length} in ${(performance.now() - t0).toFixed(0)}ms, 1σ = ${g.sigmaPct.toFixed(1)}%`);
  console.log("beat% rows=lower, cols=upper");
  console.log("        " + g.uppers.map((u) => ("+" + u.toFixed(1)).padStart(6)).join(""));
  g.cells.forEach((row, i) => console.log(g.lowers[i].toFixed(1).padStart(7) + " " + row.map((c) => (c ? c.beatHodlPct.toFixed(0) : "-").padStart(6)).join("")));
  console.log("median net vs hodl %");
  g.cells.forEach((row, i) => console.log(g.lowers[i].toFixed(1).padStart(7) + " " + row.map((c) => (c ? c.medianNetVsHodlPct.toFixed(2) : "-").padStart(6)).join("")));
  for (const m of ["beat", "median"] as const) {
    const r = robustBest(g, m);
    console.log(m, r && { lo: r.cell.lowerPct.toFixed(1), hi: r.cell.upperPct.toFixed(1), score: r.score.toFixed(2), beat: r.cell.beatHodlPct.toFixed(0), med: r.cell.medianNetVsHodlPct.toFixed(2) });
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
