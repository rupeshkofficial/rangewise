import { CoinGeckoError, isDemoPlan } from "./coingecko";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isAddress(s: string | null | undefined): s is string {
  return !!s && BASE58.test(s);
}

export function errorResponse(e: unknown): Response {
  const message = e instanceof Error ? e.message : "Unexpected error";
  const status = e instanceof CoinGeckoError ? (e.status === 404 ? 404 : 502) : /not found|Not an Orca/i.test(message) ? 404 : 500;
  console.error("[api]", message);
  return Response.json({ error: message }, { status });
}

/**
 * Headers for RangeWise's free, read-only public API: CDN caching (longer on CoinGecko's
 * Demo plan, which has a monthly call cap) and open CORS so other apps and bots can use it.
 */
export function publicHeaders(sMaxAge: number, swr = 86400): HeadersInit {
  const age = isDemoPlan() ? sMaxAge * 6 : sMaxAge;
  return {
    "cache-control": `public, s-maxage=${age}, stale-while-revalidate=${Math.max(swr, age)}`,
    "access-control-allow-origin": "*",
  };
}
