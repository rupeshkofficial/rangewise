// Inspects devnet Whirlpools: mints, decimals, price, liquidity.
// Usage: npx tsx --conditions=react-server scripts/devnet-pool.ts <pool> [...]
import { Connection, PublicKey } from "@solana/web3.js";
import { currentPrice, fetchWhirlpool } from "../src/lib/whirlpool";

async function main() {
  const conn = new Connection("https://api.devnet.solana.com", "confirmed");
  for (const addr of process.argv.slice(2)) {
    const w = await fetchWhirlpool(conn, addr);
    const decs = await Promise.all(
      [w.mintA, w.mintB].map(async (m) => {
        const info = await conn.getParsedAccountInfo(new PublicKey(m));
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (info.value?.data as any)?.parsed?.info?.decimals as number;
      }),
    );
    console.log(addr, {
      mintA: w.mintA, mintB: w.mintB, decimals: decs, tickSpacing: w.tickSpacing, feeRate: w.feeRate,
      liquidity: w.liquidityRaw, tick: w.tickCurrentIndex, price: currentPrice(w, decs[0], decs[1]),
    });
  }
}
main();
