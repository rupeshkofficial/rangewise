// Assembles everything the planner needs for one pool: CoinGecko market data +
// Solana on-chain state + a cross-check between the two.
import "server-only";
import { PublicKey } from "@solana/web3.js";
import { amountsForLiquidity } from "./clmm";
import {
  getHourlyCandles,
  getPairPools,
  getPool,
  getTokenRisk,
  type Candle,
  type PoolSummary,
  type TokenMeta,
  type TokenRisk,
} from "./coingecko";
import {
  currentPrice,
  fetchVaultBalances,
  fetchWhirlpool,
  getConnection,
  loadLiquidityMap,
  sumPositions,
  WHIRLPOOL_PROGRAM_ID,
} from "./whirlpool";

export interface PoolBundle {
  address: string;
  name: string;
  tvlUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  tokenA: TokenMeta;
  tokenB: TokenMeta;
  chain: {
    feeRate: number;
    protocolFeeRate: number;
    tickSpacing: number;
    tickCurrentIndex: number;
    price: number;
    activeLiquidity: number;
  };
  verification: {
    coingeckoPrice: number;
    coingeckoPriceTime: number;
    chainPrice: number;
    priceDiffPct: number;
    mapAmountA: number;
    mapAmountB: number;
    vaultA: number;
    vaultB: number;
    tickArraysLoaded: number;
    initializedTicks: number;
    mapComplete: boolean;
    /** Sum of every open position, read separately from the chain (null if the RPC refused). */
    positions: { count: number; amountA: number; amountB: number } | null;
  };
  segments: Array<{ price: number; liquidity: number }>;
  candles: Candle[];
  risk: { tokenA: TokenRisk | null; tokenB: TokenRisk | null };
  fetchedAt: number;
}

const cache = new Map<string, { at: number; value: PoolBundle }>();
const TTL_MS = 60_000;

async function decimalsFromChain(mint: string): Promise<number> {
  const info = await getConnection().getParsedAccountInfo(new PublicKey(mint));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (info.value?.data as any)?.parsed?.info?.decimals ?? 0;
}

function tokenMeta(summary: PoolSummary, mint: string): TokenMeta | null {
  if (summary.base?.address === mint) return summary.base;
  if (summary.quote?.address === mint) return summary.quote;
  return null;
}

export async function loadPoolBundle(address: string): Promise<PoolBundle> {
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const conn = getConnection();
  const [pool, summary] = await Promise.all([fetchWhirlpool(conn, address), getPool(address)]);

  const fallback = async (mint: string): Promise<TokenMeta> => ({
    address: mint,
    symbol: mint.slice(0, 4),
    name: mint,
    decimals: await decimalsFromChain(mint),
    image: null,
  });
  const tokenA = tokenMeta(summary, pool.mintA) ?? (await fallback(pool.mintA));
  const tokenB = tokenMeta(summary, pool.mintB) ?? (await fallback(pool.mintB));
  const decA = tokenA.decimals;
  const decB = tokenB.decimals;

  const price = currentPrice(pool, decA, decB);
  const [map, vaults, candles, riskA, riskB, positions] = await Promise.all([
    loadLiquidityMap(conn, pool, decA, decB),
    fetchVaultBalances(conn, pool),
    getHourlyCandles(address, pool.mintA),
    getTokenRisk(pool.mintA),
    getTokenRisk(pool.mintB),
    sumPositions(conn, pool, decA, decB, price),
  ]);

  // Turn the liquidity map back into token amounts and compare with the vaults.
  let mapA = 0;
  let mapB = 0;
  const segs = map.segments;
  for (let i = 0; i < segs.length - 1; i++) {
    const amt = amountsForLiquidity(segs[i].liquidity, price, segs[i].price, segs[i + 1].price);
    mapA += amt.a;
    mapB += amt.b;
  }
  const active = segs.reduce((acc, s) => (s.price <= price ? s.liquidity : acc), 0);

  // Keep the part of the map the planner can use (price / 50 .. price * 50).
  const trimmed: Array<{ price: number; liquidity: number }> = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const next = segs[i + 1];
    if (next && next.price < price / 50) continue;
    if (s.price > price * 50) break;
    trimmed.push({ price: Number(s.price.toPrecision(10)), liquidity: Number(s.liquidity.toPrecision(8)) });
  }

  const lastCandle = candles[candles.length - 1];
  const value: PoolBundle = {
    address,
    name: summary.name,
    tvlUsd: summary.tvlUsd,
    volume24hUsd: summary.volume24hUsd,
    createdAt: summary.createdAt,
    tokenA,
    tokenB,
    chain: {
      feeRate: pool.feeRate,
      protocolFeeRate: pool.protocolFeeRate,
      tickSpacing: pool.tickSpacing,
      tickCurrentIndex: pool.tickCurrentIndex,
      price,
      activeLiquidity: active,
    },
    verification: {
      coingeckoPrice: lastCandle?.c ?? 0,
      coingeckoPriceTime: lastCandle?.t ?? 0,
      chainPrice: price,
      priceDiffPct: lastCandle ? ((lastCandle.c - price) / price) * 100 : 0,
      mapAmountA: mapA,
      mapAmountB: mapB,
      vaultA: vaults.a,
      vaultB: vaults.b,
      tickArraysLoaded: map.tickArraysLoaded,
      initializedTicks: map.initializedTicks,
      mapComplete: map.complete,
      positions: positions && { count: positions.positions, amountA: positions.amountA, amountB: positions.amountB },
    },
    segments: trimmed,
    candles,
    risk: { tokenA: riskA, tokenB: riskB },
    fetchedAt: Date.now(),
  };
  cache.set(address, { at: Date.now(), value });
  return value;
}

export interface PairPool extends PoolSummary {
  /** True when this is an Orca Whirlpool RangeWise can simulate. */
  simulatable: boolean;
}

/** All pools for the same pair (any DEX), flagged by whether we can simulate them. */
export async function loadPairPools(mintA: string, mintB: string): Promise<PairPool[]> {
  const pools = await getPairPools(mintA, mintB);
  const infos = await getConnection().getMultipleAccountsInfo(pools.map((p) => new PublicKey(p.address)));
  return pools
    .map((p, i) => ({
      ...p,
      simulatable: !!infos[i] && infos[i]!.owner.equals(WHIRLPOOL_PROGRAM_ID) && infos[i]!.data.length === 653,
    }))
    .sort((a, b) => b.tvlUsd - a.tvlUsd);
}
