// Simulates the open-position transaction on mainnet for a wallet that already holds
// SOL and USDC, without any signatures. Proves the transaction is valid end to end.
// Usage: npx tsx --env-file=.env.local --conditions=react-server scripts/simulate-open.ts [owner]
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { buildOpenPositionTx } from "../src/lib/orcaTx";
import { getRpcUrl } from "../src/lib/whirlpool";

const POOL = "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE"; // SOL/USDC
const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const SYSTEM = "11111111111111111111111111111111";

async function findFundedWallet(conn: Connection): Promise<string> {
  const largest = await conn.getTokenLargestAccounts(USDC);
  for (const acc of largest.value.slice(0, 20)) {
    const info = await conn.getParsedAccountInfo(acc.address);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const owner = (info.value?.data as any)?.parsed?.info?.owner as string | undefined;
    if (!owner) continue;
    const ownerAcc = await conn.getAccountInfo(new PublicKey(owner));
    if (ownerAcc && ownerAcc.owner.toBase58() === SYSTEM && ownerAcc.lamports > 1e9) return owner;
  }
  throw new Error("no funded system wallet found");
}

async function main() {
  const conn = new Connection(getRpcUrl(), "confirmed");
  const owner = process.argv[2] ?? (await findFundedWallet(conn));
  console.log("simulating for", owner);
  const tx = await buildOpenPositionTx({
    cluster: "mainnet",
    pool: POOL,
    owner,
    tokenMaxA: String(0.05 * 1e9), // 0.05 SOL
    tokenMaxB: String(3 * 1e6), // 3 USDC
    lowerPrice: 50,
    upperPrice: 70,
    slippageBps: 100,
  });
  console.log({ ...tx, transaction: tx.transaction.slice(0, 40) + "…" });
  const vtx = VersionedTransaction.deserialize(Buffer.from(tx.transaction, "base64"));
  console.log("signers required:", vtx.message.header.numRequiredSignatures, "present:", vtx.signatures.filter((s) => s.some((b) => b !== 0)).length);
  const positionPda = PublicKey.findProgramAddressSync(
    [Buffer.from("position"), new PublicKey(tx.positionMint).toBuffer()],
    new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc"),
  )[0];
  const sim = await conn.simulateTransaction(vtx, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    accounts: { encoding: "base64", addresses: [positionPda.toBase58()] },
  });
  const posAcc = sim.value.accounts?.[0];
  if (posAcc) {
    const d = Buffer.from(posAcc.data[0], "base64");
    const liq = d.readBigUInt64LE(72) + (d.readBigUInt64LE(80) << BigInt(64));
    console.log("position after tx: liquidity", liq.toString(), "ticks", d.readInt32LE(88), d.readInt32LE(92));
  } else console.log("position account not returned");
  console.log("err:", JSON.stringify(sim.value.err), "units:", sim.value.unitsConsumed);
  const logs = sim.value.logs ?? [];
  const keys = vtx.message.staticAccountKeys.map((k) => k.toBase58());
  console.log("programs:", vtx.message.compiledInstructions.map((ix) => keys[ix.programIdIndex].slice(0, 6)).join(" "));
  console.log(logs.filter((l) => /Instruction:|failed|Error|insufficient|invoke \[1\]/i.test(l)).join("\n"));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
