import { loadPairPools } from "@/lib/poolBundle";
import { errorResponse, isAddress, publicHeaders } from "@/lib/http";

// GET /api/pair?a=<mintA>&b=<mintB> -> every pool for the pair across Solana DEXes
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const a = sp.get("a");
  const b = sp.get("b");
  if (!isAddress(a) || !isAddress(b)) return Response.json({ error: "Invalid mint" }, { status: 400 });
  try {
    const pools = await loadPairPools(a, b);
    return Response.json({ pools }, { headers: publicHeaders(600) });
  } catch (e) {
    return errorResponse(e);
  }
}
