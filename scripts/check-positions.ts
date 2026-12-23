// Lists a wallet's Orca positions the way /positions shows them.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/check-positions.ts <wallet> [mainnet|devnet]
import { loadPositions } from "../src/lib/positions";

async function main() {
  const [owner, cluster = "mainnet"] = process.argv.slice(2);
  const ps = await loadPositions(owner, cluster === "devnet" ? "devnet" : "mainnet");
  console.table(
    ps.map((p) => ({
      pair: p.pair,
      status: p.status,
      range: `${p.lower.toPrecision(5)} – ${p.upper.toPrecision(5)}`,
      price: p.price.toPrecision(5),
      pct: `${p.lowerPct.toFixed(1)} / +${p.upperPct.toFixed(1)}`,
      a: p.amountA.toFixed(4),
      b: p.amountB.toFixed(4),
      usd: p.valueUsd?.toFixed(2) ?? "-",
    })),
  );
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
