import { connection } from "next/server";
import { getBoard } from "@/lib/board";
import { errorResponse } from "@/lib/http";

// Scanning ~20 pools can take a while on a cold start; the CDN serves it afterwards.
export const maxDuration = 300;

// GET /api/board -> replay + range finder results for the top Orca pools
export async function GET() {
  await connection(); // computed per request (then cached by the CDN), never at build time
  try {
    const board = await getBoard();
    return Response.json(board, {
      headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=86400" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
