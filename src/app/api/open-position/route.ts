import { buildOpenPositionTx } from "@/lib/orcaTx";
import { errorResponse, isAddress } from "@/lib/http";
import { parseCluster } from "@/lib/whirlpool";

export const maxDuration = 30;

const UINT = /^\d{1,30}$/;

// POST { cluster?, pool, owner, tokenMaxA, tokenMaxB, lowerPrice, upperPrice, slippageBps }
// -> a transaction for the owner's wallet to sign. Nothing is sent from here.
export async function POST(req: Request) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const cluster = parseCluster(b?.cluster);
  const ok =
    cluster != null &&
    isAddress(b?.pool) &&
    isAddress(b?.owner) &&
    UINT.test(String(b?.tokenMaxA)) &&
    UINT.test(String(b?.tokenMaxB)) &&
    Number.isFinite(b?.lowerPrice) &&
    Number.isFinite(b?.upperPrice) &&
    b.lowerPrice > 0 &&
    b.upperPrice > b.lowerPrice &&
    Number.isInteger(b?.slippageBps) &&
    b.slippageBps >= 1 &&
    b.slippageBps <= 500;
  if (!ok) return Response.json({ error: "Invalid open-position request" }, { status: 400 });
  try {
    const tx = await buildOpenPositionTx({
      cluster: cluster!,
      pool: b.pool,
      owner: b.owner,
      tokenMaxA: String(b.tokenMaxA),
      tokenMaxB: String(b.tokenMaxB),
      lowerPrice: b.lowerPrice,
      upperPrice: b.upperPrice,
      slippageBps: b.slippageBps,
    });
    return Response.json(tx, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
