// Sanity check for the on-chain liquidity reconstruction.
// Usage: npx tsx --conditions=react-server scripts/verify-pool.ts <whirlpool address>
// Rebuilds the liquidity map, converts it back into token amounts, and compares those
// with the pool's actual vault balances. A close match means the map is complete.
import { amountsForLiquidity } from "../src/lib/clmm";
import {
  currentPrice,
  fetchVaultBalances,
  fetchWhirlpool,
  getConnection,
  loadLiquidityMap,
} from "../src/lib/whirlpool";

async function main() {
  const address = process.argv[2] ?? "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
  const conn = getConnection();
  const pool = await fetchWhirlpool(conn, address);
  const [ma, mb] = await Promise.all([
    conn.getParsedAccountInfo(new (await import("@solana/web3.js")).PublicKey(pool.mintA)),
    conn.getParsedAccountInfo(new (await import("@solana/web3.js")).PublicKey(pool.mintB)),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const decA = (ma.value!.data as any).parsed.info.decimals;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const decB = (mb.value!.data as any).parsed.info.decimals;
  const price = currentPrice(pool, decA, decB);
  console.log({ ...pool, decA, decB, price });

  const map = await loadLiquidityMap(conn, pool, decA, decB);
  console.log("arrays", map.tickArraysLoaded, "ticks", map.initializedTicks, "segments", map.segments.length);
  console.log("covered", map.coveredMinPrice.toFixed(4), "-", map.coveredMaxPrice.toFixed(4));

  let a = 0;
  let b = 0;
  const segs = map.segments;
  for (let i = 0; i < segs.length - 1; i++) {
    const amt = amountsForLiquidity(segs[i].liquidity, price, segs[i].price, segs[i + 1].price);
    a += amt.a;
    b += amt.b;
  }
  console.log("complete map:", map.complete, "edge liquidity", segs[0].liquidity, segs[segs.length - 1].liquidity);
  const vaults = await fetchVaultBalances(conn, pool);
  console.log("map-implied A", a.toFixed(2), "vault A", vaults.a.toFixed(2), "ratio", (a / vaults.a).toFixed(3));
  console.log("map-implied B", b.toFixed(2), "vault B", vaults.b.toFixed(2), "ratio", (b / vaults.b).toFixed(3));
  const near = segs.filter((s) => Math.abs(s.price / price - 1) < 0.03);
  console.log("segments within 3%:", near.map((s) => `${s.price.toFixed(3)}:${s.liquidity.toExponential(3)}`).join(" "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
