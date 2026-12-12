import { getTopOrcaPools, searchPools } from "@/lib/coingecko";
import { errorResponse } from "@/lib/http";

// GET /api/pools            -> top Orca pools by 24h volume
// GET /api/pools?q=bonk     -> Orca pools matching a symbol, name or address
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  try {
    const pools = q ? (await searchPools(q)).filter((p) => p.dex === "orca") : await getTopOrcaPools(1);
    return Response.json(
      { pools: pools.filter((p) => p.tvlUsd > 0) },
      { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=86400" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
