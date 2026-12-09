import { errorResponse, isAddress } from "@/lib/http";
import { buildSwapTx } from "@/lib/orcaTx";
import { DEVNET_TEST_POOL } from "@/lib/whirlpool";

export const maxDuration = 30;

const UINT = /^\d{1,30}$/;

// POST { pool, owner, inputMint, inputAmount, slippageBps } -> a swap transaction for the owner's wallet.
// Devnet test pool only: it exists so a tester with free devnet SOL can get the second token.
export async function POST(req: Request) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const ok =
    b?.pool === DEVNET_TEST_POOL &&
    isAddress(b?.owner) &&
    isAddress(b?.inputMint) &&
    UINT.test(String(b?.inputAmount)) &&
    BigInt(b.inputAmount) > BigInt(0) &&
    Number.isInteger(b?.slippageBps) &&
    b.slippageBps >= 1 &&
    b.slippageBps <= 500;
  if (!ok) return Response.json({ error: "Invalid swap request (devnet test pool only)" }, { status: 400 });
  try {
    const tx = await buildSwapTx({
      cluster: "devnet",
      pool: b.pool,
      owner: b.owner,
      inputMint: b.inputMint,
      inputAmount: String(b.inputAmount),
      slippageBps: b.slippageBps,
    });
    return Response.json(tx, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
