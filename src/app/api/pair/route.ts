import { loadPairPools } from "@/lib/poolBundle";
import { errorResponse, isAddress } from "@/lib/http";

// GET /api/pair?a=<mintA>&b=<mintB> -> every pool for the pair across Solana DEXes
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const a = sp.get("a");
  const b = sp.get("b");
  if (!isAddress(a) || !isAddress(b)) return Response.json({ error: "Invalid mint" }, { status: 400 });
  try {
    const pools = await loadPairPools(a, b);
    return Response.json({ pools }, { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=86400" } });
  } catch (e) {
    return errorResponse(e);
  }
}
