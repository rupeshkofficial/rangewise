// Dry run of the alert check on one wallet: reads positions without CoinGecko (as the scheduled check does)
// and pretends every position was last seen out of range, to print the messages a recovery would send.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/check-alerts.ts <wallet> [mainnet|devnet]
import { diffPositions } from "../src/lib/alerts/diff";
import { loadPositions } from "../src/lib/positions";

async function main() {
  const [owner, cluster = "mainnet"] = process.argv.slice(2);
  const t = Date.now();
  const ps = (await loadPositions(owner, cluster === "devnet" ? "devnet" : "mainnet", { market: false })).filter((p) => !p.empty);
  console.log(`${ps.length} open positions read in ${Date.now() - t} ms (no CoinGecko calls)`);
  const prev = Object.fromEntries(ps.map((p) => [p.positionMint, { pair: "SOL/devUSDC (remembered)", status: "out" as const }]));
  const { events } = diffPositions(prev, ps);
  for (const e of events.slice(0, 3)) console.log(e.kind, e.position.pair, e.position.status, e.position.lower.toFixed(2), e.position.upper.toFixed(2), e.position.price.toFixed(2));
  console.log(`${events.length} events`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
