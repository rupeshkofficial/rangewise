// Server-side CoinGecko API client. The API key never leaves the server.
import "server-only";

// Two plans are supported: a paid key uses the Pro API, a free Demo key uses the public API
// (same on-chain endpoints, but a monthly cap, so callers cache longer on Demo; see cacheScale()).
// The plan is detected from CoinGecko's own answer, so a key works whichever variable it is in:
// COINGECKO_API_KEY (paid, preferred) or COINGECKO_DEMO_API_KEY (free, also the fallback when
// the paid key stops working, e.g. after it expires).
type Kind = "pro" | "demo";
type Plan = { base: string; header: string; key: string; name: Kind };

const ENDPOINT: Record<Kind, { base: string; header: string }> = {
  pro: { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" },
  demo: { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" },
};
/** What CoinGecko told us each key really is. */
const detected = new Map<string, Kind>();
/** Keys CoinGecko rejected (expired or revoked). */
const rejected = new Set<string>();

function plan(): Plan | null {
  const candidates: Array<{ key: string; guess: Kind }> = [];
  if (process.env.COINGECKO_API_KEY) candidates.push({ key: process.env.COINGECKO_API_KEY.trim(), guess: "pro" });
  if (process.env.COINGECKO_DEMO_API_KEY) candidates.push({ key: process.env.COINGECKO_DEMO_API_KEY.trim(), guess: "demo" });
  const c = candidates.find((x) => !rejected.has(x.key)) ?? candidates[0];
  if (!c) return null;
  const name = detected.get(c.key) ?? c.guess;
  return { ...ENDPOINT[name], key: c.key, name };
}

/** True when running on the free Demo plan (10,000 calls a month): cache everything longer. */
export function isDemoPlan(): boolean {
  return plan()?.name === "demo";
}

/** Multiplier for cache lifetimes: 1 on Pro, 6 on Demo. */
const cacheScale = () => (isDemoPlan() ? 6 : 1);

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Small in-memory cache so repeated views of a pool don't spend API calls.
const memo = new Map<string, { until: number; value: Promise<unknown> }>();
// Last good response per path, served if CoinGecko is briefly unreachable.
const lastGood = new Map<string, unknown>();

async function cg<T>(path: string, ttlSeconds: number): Promise<T> {
  const hit = memo.get(path);
  if (hit && hit.until > Date.now()) return hit.value as Promise<T>;
  const value = fetchWithRetry<T>(path).then(
    (v) => {
      lastGood.set(path, v);
      if (lastGood.size > 500) lastGood.delete(lastGood.keys().next().value!);
      return v;
    },
    (e) => {
      memo.delete(path);
      if (lastGood.has(path)) return lastGood.get(path) as T;
      throw e;
    },
  );
  memo.set(path, { until: Date.now() + ttlSeconds * cacheScale() * 1000, value });
  if (memo.size > 500) memo.delete(memo.keys().next().value!);
  return value;
}

/** Network errors, timeouts, 429 and 5xx are retried once; other errors (bad key, 404) are not. */
async function fetchWithRetry<T>(path: string): Promise<T> {
  try {
    return await fetchJson<T>(path);
  } catch (e) {
    const status = e instanceof CoinGeckoError ? e.status : 0;
    if (status !== 0 && status !== 429 && status < 500) throw e;
    await new Promise((r) => setTimeout(r, 400));
    return fetchJson<T>(path);
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  return request<T>(path, 0);
}

async function request<T>(path: string, attempt: number): Promise<T> {
  const p = plan();
  if (!p) throw new CoinGeckoError(500, "Set COINGECKO_API_KEY (paid) or COINGECKO_DEMO_API_KEY (free) on the server");
  const res = await fetch(`${p.base}${path}`, {
    headers: { [p.header]: p.key, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (attempt < 2) {
      // A Demo key sent to the Pro API (or the reverse) gets a 400 that names the right plan.
      if (res.status === 400 && /using (a )?demo api key/i.test(body)) {
        detected.set(p.key, "demo");
        return request<T>(path, attempt + 1);
      }
      if (res.status === 400 && /using (a )?pro api key/i.test(body)) {
        detected.set(p.key, "pro");
        return request<T>(path, attempt + 1);
      }
      // An expired or revoked key: fall back to the other key if there is one.
      if ((res.status === 401 || res.status === 403) && !rejected.has(p.key)) {
        rejected.add(p.key);
        const next = plan();
        if (next && next.key !== p.key) return request<T>(path, attempt + 1);
      }
    }
    throw new CoinGeckoError(res.status, `CoinGecko ${res.status} for ${path.split("?")[0]}`);
  }
  return res.json() as Promise<T>;
}

// ---------- Types (only the fields we use) ----------

interface Rel {
  data: { id: string; type: string };
}
interface PoolResource {
  id: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    reserve_in_usd: string | null;
    volume_usd: { h1?: string; h6?: string; h24?: string };
    base_token_price_usd: string | null;
    quote_token_price_usd: string | null;
    price_change_percentage?: { h24?: string };
    transactions?: { h24?: { buys: number; sells: number } };
  };
  relationships: { base_token: Rel; quote_token: Rel; dex: Rel };
}
interface TokenResource {
  id: string;
  type: string;
  attributes: { address: string; name: string; symbol: string; decimals: number; image_url: string | null };
}
interface PoolsResponse {
  data: PoolResource[];
  included?: TokenResource[];
}
interface PoolResponse {
  data: PoolResource;
  included?: TokenResource[];
}
interface OhlcvResponse {
  data: { attributes: { ohlcv_list: number[][] } };
}

export interface TokenMeta {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  image: string | null;
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  tvlUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  base: TokenMeta | null;
  quote: TokenMeta | null;
}

const addrFromId = (id: string) => id.replace(/^solana_/, "");

function toSummary(p: PoolResource, included: TokenResource[] = []): PoolSummary {
  const tok = (rel: Rel): TokenMeta | null => {
    const t = included.find((i) => i.id === rel.data.id);
    if (!t) return null;
    return {
      address: t.attributes.address,
      symbol: t.attributes.symbol,
      name: t.attributes.name,
      decimals: t.attributes.decimals,
      image: t.attributes.image_url && !t.attributes.image_url.includes("missing") ? t.attributes.image_url : null,
    };
  };
  return {
    address: p.attributes.address,
    name: p.attributes.name,
    dex: p.relationships.dex.data.id,
    tvlUsd: Number(p.attributes.reserve_in_usd ?? 0),
    volume24hUsd: Number(p.attributes.volume_usd?.h24 ?? 0),
    createdAt: p.attributes.pool_created_at,
    base: tok(p.relationships.base_token),
    quote: tok(p.relationships.quote_token),
  };
}

// ---------- Endpoints ----------

/** Top Orca pools on Solana by 24h volume. */
export async function getTopOrcaPools(page = 1): Promise<PoolSummary[]> {
  const r = await cg<PoolsResponse>(
    `/onchain/networks/solana/dexes/orca/pools?page=${page}&sort=h24_volume_usd_desc&include=base_token,quote_token`,
    300,
  );
  return r.data.map((p) => toSummary(p, r.included));
}

/** Search Solana pools by token symbol, name or address. */
export async function searchPools(query: string): Promise<PoolSummary[]> {
  const r = await cg<PoolsResponse>(
    `/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token,quote_token`,
    300,
  );
  return r.data.map((p) => toSummary(p, r.included));
}

export async function getPool(address: string): Promise<PoolSummary> {
  const r = await cg<PoolResponse>(
    `/onchain/networks/solana/pools/${address}?include=base_token,quote_token,dex`,
    120,
  );
  return toSummary(r.data, r.included);
}

const MAJORS = new Set([
  "So11111111111111111111111111111111111111112", // SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

/**
 * Every pool (any DEX) that trades `mintA` against `mintB`. Searches the top pools of the
 * less common token, since a major like SOL has thousands of pools with other tokens.
 */
export async function getPairPools(mintA: string, mintB: string): Promise<PoolSummary[]> {
  const anchor = MAJORS.has(mintA) && !MAJORS.has(mintB) ? mintB : mintA;
  const pages = await Promise.all(
    [1, 2, 3].map((page) =>
      cg<PoolsResponse>(
        `/onchain/networks/solana/tokens/${anchor}/pools?page=${page}&sort=h24_volume_usd_liquidity_desc&include=base_token,quote_token`,
        600,
      ).catch(() => ({ data: [], included: [] }) as PoolsResponse),
    ),
  );
  const out: PoolSummary[] = [];
  for (const r of pages) {
    for (const p of r.data) {
      const a = addrFromId(p.relationships.base_token.data.id);
      const b = addrFromId(p.relationships.quote_token.data.id);
      if ((a === mintA && b === mintB) || (a === mintB && b === mintA)) out.push(toSummary(p, r.included));
    }
  }
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.address) ? false : (seen.add(p.address), true)));
}

export interface TokenRisk {
  address: string;
  gtScore: number | null;
  holders: number | null;
  topTenHolderPct: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: string | null;
}

export async function getTokenRisk(address: string): Promise<TokenRisk | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await cg<any>(`/onchain/networks/solana/tokens/${address}/info`, 3600);
    const a = r.data.attributes;
    const dist = a.holders?.distribution_percentage;
    return {
      address,
      gtScore: typeof a.gt_score === "number" ? a.gt_score : null,
      holders: a.holders?.count ?? null,
      topTenHolderPct: dist?.top_10 != null ? Number(dist.top_10) : null,
      mintAuthority: a.mint_authority ?? null,
      freezeAuthority: a.freeze_authority ?? null,
      isHoneypot: a.is_honeypot ?? null,
    };
  } catch {
    return null;
  }
}

export interface Candle {
  t: number; // unix seconds, start of hour
  o: number;
  h: number;
  l: number;
  c: number;
  /** Pool price is token B per token A. Volume is in USD. */
  volumeUsd: number;
  /** USD price of token A at the close. */
  usdA: number;
}

/**
 * Hourly candles oriented like the Whirlpool (price of mintA in mintB), joined with
 * USD volume and USD price of mintA. Oldest first. Up to 1000 hours (~41 days).
 */
export async function getHourlyCandles(pool: string, mintA: string): Promise<Candle[]> {
  const q = `aggregate=1&limit=1000&token=${mintA}`;
  const [inToken, inUsd] = await Promise.all([
    cg<OhlcvResponse>(`/onchain/networks/solana/pools/${pool}/ohlcv/hour?${q}&currency=token`, 300),
    cg<OhlcvResponse>(`/onchain/networks/solana/pools/${pool}/ohlcv/hour?${q}&currency=usd`, 300),
  ]);
  const usd = new Map<number, number[]>();
  for (const row of inUsd.data.attributes.ohlcv_list) usd.set(row[0], row);
  const out: Candle[] = [];
  for (const [t, o, h, l, c] of inToken.data.attributes.ohlcv_list) {
    const u = usd.get(t);
    if (!u) continue;
    out.push({ t, o, h, l, c, volumeUsd: u[5], usdA: u[4] });
  }
  return out.sort((x, y) => x.t - y.t);
}
