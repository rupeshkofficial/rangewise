// Finds a few mainnet wallets holding Orca positions in a pool (for testing My positions and alerts).
// Usage: npx tsx --env-file=.env.local scripts/find-lp-wallet.ts [whirlpool]
import { Connection, PublicKey } from "@solana/web3.js";

const WHIRLPOOL_PROGRAM = new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc");

async function main() {
  const pool = process.argv[2] ?? "HktfL7iwGKT5QHjywQkcDnZXScoh811k7akrMZJkCcEF";
  const conn = new Connection(process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com", "confirmed");
  const accs = await conn.getProgramAccounts(WHIRLPOOL_PROGRAM, {
    filters: [{ dataSize: 216 }, { memcmp: { offset: 8, bytes: pool } }],
    dataSlice: { offset: 40, length: 32 },
  });
  console.log(`${accs.length} positions in pool`);
  const owners = new Set<string>();
  for (const a of accs.slice(-40)) {
    if (owners.size >= 5) break;
    const mint = new PublicKey(a.account.data);
    const largest = await conn.getTokenLargestAccounts(mint).catch(() => null);
    const holder = largest?.value.find((x) => x.uiAmount === 1);
    if (!holder) continue;
    const info = await conn.getParsedAccountInfo(holder.address);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const owner = (info.value?.data as any)?.parsed?.info?.owner;
    if (owner) owners.add(owner);
  }
  console.log([...owners].join("\n"));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
