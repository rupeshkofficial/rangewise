// Runs the Range Board scan locally and prints a summary.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/check-board.ts
import { getBoard } from "../src/lib/board";

async function main() {
  const t = Date.now();
  const b = await getBoard();
  console.log(`scanned in ${((Date.now() - t) / 1000).toFixed(1)}s`, b.stats, "bytes", JSON.stringify(b).length);
  console.table(
    b.rows.map((r) => ({
      pair: r.pair,
      stable: r.stable,
      move: r.movePct.toFixed(1),
      apr: r.lastWeek.feeAprPct.toFixed(0),
      vsHold: r.lastWeek.netVsHodlUsd.toFixed(2),
      trap: r.aprTrap,
      bal: r.balanced.beatHodlPct.toFixed(0) + " " + r.balanced.verdict,
      best: r.best ? `${r.best.lowerPct.toFixed(1)}/+${r.best.upperPct.toFixed(1)} ${r.best.beatHodlPct.toFixed(0)}%` : "-",
      pos: r.positions,
    })),
  );
  console.log("hero", b.hero && { pair: b.hero.pair, pts: b.hero.points.length, fees: b.hero.feesUsd, net: b.hero.netVsHodlUsd, beat: b.hero.beatHodlPct });
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
