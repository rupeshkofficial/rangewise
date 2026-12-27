import { connection } from "next/server";
import { errorResponse } from "@/lib/http";
import { loadPositions } from "@/lib/positions";
import { parseCluster } from "@/lib/whirlpool";

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/positions?owner=<wallet>&cluster=mainnet|devnet -> the wallet's Orca positions, valued
export async function GET(req: Request) {
  await connection();
  const u = new URL(req.url).searchParams;
  const owner = u.get("owner")?.trim() ?? "";
  const cluster = parseCluster(u.get("cluster"));
  if (!ADDRESS.test(owner)) return Response.json({ error: "Enter a valid Solana wallet address." }, { status: 400 });
  if (!cluster) return Response.json({ error: "cluster must be mainnet or devnet" }, { status: 400 });
  try {
    const positions = await loadPositions(owner, cluster);
    return Response.json({ owner, cluster, positions }, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=120", "access-control-allow-origin": "*" } });
  } catch (e) {
    return errorResponse(e);
  }
}
