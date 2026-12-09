// Simulates the devnet test flow (swap SOL -> devUSDC, then open a position) for a devnet
// wallet that already holds SOL and devUSDC, without signatures.
// Usage: npx tsx --conditions=react-server scripts/simulate-devnet.ts [owner]
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { buildOpenPositionTx, buildSwapTx } from "../src/lib/orcaTx";
import { currentPrice, DEVNET_TEST_POOL, fetchWhirlpool, getRpcUrl } from "../src/lib/whirlpool";

const WSOL = "So11111111111111111111111111111111111111112";
const DEV_USDC = new PublicKey("BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k");
const SYSTEM = "11111111111111111111111111111111";

// A wallet that recently traded on the test pool and still holds SOL and devUSDC.
async function findFundedWallet(conn: Connection): Promise<string> {
  const sigs = await conn.getSignaturesForAddress(new PublicKey(DEVNET_TEST_POOL), { limit: 40 });
  const seen = new Set<string>();
  for (const s of sigs) {
    if (s.err) continue;
    const tx = await conn.getTransaction(s.signature, { maxSupportedTransactionVersion: 0 });
    const payer = tx?.transaction.message.staticAccountKeys[0]?.toBase58();
    if (!payer || seen.has(payer)) continue;
    seen.add(payer);
    const acc = await conn.getAccountInfo(new PublicKey(payer));
    if (!acc || acc.owner.toBase58() !== SYSTEM || acc.lamports < 0.5e9) continue;
    const usdc = await conn.getParsedTokenAccountsByOwner(new PublicKey(payer), { mint: DEV_USDC });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const amount = usdc.value.reduce((t, a) => t + ((a.account.data as any).parsed.info.tokenAmount.uiAmount ?? 0), 0);
    if (amount > 5) return payer;
  }
  throw new Error("no funded devnet wallet found");
}

async function simulate(conn: Connection, label: string, b64: string, positionMint?: string) {
  const vtx = VersionedTransaction.deserialize(Buffer.from(b64, "base64"));
  const watch = positionMint
    ? [PublicKey.findProgramAddressSync([Buffer.from("position"), new PublicKey(positionMint).toBuffer()], new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc"))[0].toBase58()]
    : [];
  const sim = await conn.simulateTransaction(vtx, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    ...(watch.length ? { accounts: { encoding: "base64" as const, addresses: watch } } : {}),
  });
  const logs = sim.value.logs ?? [];
  console.log(`${label}: err=${JSON.stringify(sim.value.err)} units=${sim.value.unitsConsumed} logLines=${logs.length} last="${logs[logs.length - 1]}"`);
  const pos = sim.value.accounts?.[0];
  if (pos) {
    const d = Buffer.from(pos.data[0], "base64");
    const liq = d.readBigUInt64LE(72) + (d.readBigUInt64LE(80) << BigInt(64));
    console.log("position after tx: liquidity", liq.toString(), "ticks", d.readInt32LE(88), d.readInt32LE(92));
  }
  console.log(logs.filter((l) => /Instruction:|failed|Error|insufficient/i.test(l)).join("\n"));
}

async function main() {
  const conn = new Connection(getRpcUrl("devnet"), "confirmed");
  const owner = process.argv[2] ?? (await findFundedWallet(conn));
  const w = await fetchWhirlpool(conn, DEVNET_TEST_POOL);
  const price = currentPrice(w, 9, 6);
  console.log("devnet wallet", owner, "pool price", price);

  const swap = await buildSwapTx({ cluster: "devnet", pool: DEVNET_TEST_POOL, owner, inputMint: WSOL, inputAmount: String(0.05e9), slippageBps: 100 });
  await simulate(conn, "swap 0.05 SOL", swap.transaction);

  const open = await buildOpenPositionTx({
    cluster: "devnet",
    pool: DEVNET_TEST_POOL,
    owner,
    tokenMaxA: String(0.1e9),
    tokenMaxB: String(Math.floor(0.1 * price * 1e6)),
    lowerPrice: price * 0.88,
    upperPrice: price * 1.13,
    slippageBps: 100,
  });
  await simulate(conn, "open position", open.transaction, open.positionMint);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
