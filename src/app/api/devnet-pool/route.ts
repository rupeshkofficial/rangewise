import { Connection } from "@solana/web3.js";
import { errorResponse } from "@/lib/http";
import { currentPrice, DEVNET_TEST_POOL, fetchWhirlpool, getRpcUrl } from "@/lib/whirlpool";

// The devnet test pool's live state, so the browser can size a test position at its price.
export async function GET() {
  try {
    const conn = new Connection(getRpcUrl("devnet"), "confirmed");
    const w = await fetchWhirlpool(conn, DEVNET_TEST_POOL);
    // SOL (9 decimals) / devUSDC (6 decimals): fixed for this pool.
    const tokenA = { address: w.mintA, symbol: "SOL", decimals: 9 };
    const tokenB = { address: w.mintB, symbol: "devUSDC", decimals: 6 };
    return Response.json(
      { address: DEVNET_TEST_POOL, tokenA, tokenB, price: currentPrice(w, 9, 6), feeRate: w.feeRate },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
