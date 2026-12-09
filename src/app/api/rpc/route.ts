import { getRpcUrl, parseCluster } from "@/lib/whirlpool";

// Browser -> server -> Solana RPC. Keeps the RPC key off the client and only
// forwards the methods a wallet flow needs.
const ALLOWED = new Set([
  "getAccountInfo",
  "getBalance",
  "getBlockHeight",
  "getEpochInfo",
  "getFeeForMessage",
  "getGenesisHash",
  "getLatestBlockhash",
  "getMinimumBalanceForRentExemption",
  "getMultipleAccounts",
  "getRecentPrioritizationFees",
  "getSignatureStatuses",
  "getSlot",
  "getTokenAccountBalance",
  "getTokenAccountsByOwner",
  "getTransaction",
  "getVersion",
  "isBlockhashValid",
  "sendTransaction",
  "simulateTransaction",
]);

type RpcCall = { method?: string; id?: unknown };

export async function POST(req: Request) {
  // ?cluster=devnet routes to devnet for the free test flow; default is mainnet.
  const cluster = parseCluster(new URL(req.url).searchParams.get("cluster"));
  if (!cluster) return Response.json({ error: "Unknown cluster" }, { status: 400 });
  let body: RpcCall | RpcCall[];
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const calls = Array.isArray(body) ? body : [body];
  if (calls.length > 20) return Response.json({ error: "Batch too large" }, { status: 400 });
  const bad = calls.find((c) => !c.method || !ALLOWED.has(c.method));
  if (bad) {
    return Response.json(
      { jsonrpc: "2.0", id: bad.id ?? null, error: { code: -32601, message: `Method not allowed: ${bad.method}` } },
      { status: 200 },
    );
  }
  const res = await fetch(getRpcUrl(cluster), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } });
}
