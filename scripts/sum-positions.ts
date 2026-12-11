// Independent check of the liquidity map: sums every Position account of a Whirlpool.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/sum-positions.ts [pool]
import { amountsForLiquidity, rawToHumanLiquidity, tickToPrice } from "../src/lib/clmm";
import { loadPoolBundle } from "../src/lib/poolBundle";
import { currentPrice, fetchWhirlpool, getConnection, WHIRLPOOL_PROGRAM_ID } from "../src/lib/whirlpool";

async function main() {
  const address = process.argv[2] ?? "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
  const conn = getConnection();
  const b = await loadPoolBundle(address);
  const decA = b.tokenA.decimals;
  const decB = b.tokenB.decimals;
  const pool = await fetchWhirlpool(conn, address);
  const price = currentPrice(pool, decA, decB);
  const accs = await conn.getProgramAccounts(WHIRLPOOL_PROGRAM_ID, {
    filters: [{ dataSize: 216 }, { memcmp: { offset: 8, bytes: address } }],
  });
  let a = 0, bb = 0, owedA = 0, owedB = 0, n = 0;
  for (const { account } of accs) {
    const d = account.data as Buffer;
    const liq = d.readBigUInt64LE(72) + (d.readBigUInt64LE(80) << BigInt(64));
    owedA += Number(d.readBigUInt64LE(112)) / 10 ** decA;
    owedB += Number(d.readBigUInt64LE(136)) / 10 ** decB;
    if (liq === BigInt(0)) continue;
    n++;
    const L = rawToHumanLiquidity(Number(liq), decA, decB);
    const amt = amountsForLiquidity(L, price, tickToPrice(d.readInt32LE(88), decA, decB), tickToPrice(d.readInt32LE(92), decA, decB));
    a += amt.a;
    bb += amt.b;
  }
  const v = b.verification;
  console.log(`${accs.length} position accounts, ${n} with liquidity`);
  console.log(`positions sum : ${a.toFixed(2)} ${b.tokenA.symbol}  ${bb.toFixed(2)} ${b.tokenB.symbol}`);
  console.log(`liquidity map : ${v.mapAmountA.toFixed(2)}  ${v.mapAmountB.toFixed(2)}`);
  console.log(`vaults        : ${v.vaultA.toFixed(2)}  ${v.vaultB.toFixed(2)}`);
  console.log(`stored fees owed in positions: ${owedA.toFixed(2)}  ${owedB.toFixed(2)}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
