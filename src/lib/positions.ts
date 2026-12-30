// Reads a wallet's Orca Whirlpool positions from Solana and values them.
// Uses Orca's SDK to find position NFTs, then RangeWise's own pool reader for price and decimals.
import "server-only";
import { fetchPositionsForOwner, WhirlpoolDeployment } from "@orca-so/whirlpools";
import { address, createSolanaRpc } from "@solana/kit";
import { Connection, PublicKey } from "@solana/web3.js";
import { amountsForLiquidity, rawToHumanLiquidity, tickToPrice } from "./clmm";
import { getHourlyCandles, getPool } from "./coingecko";
import { type Cluster, currentPrice, DEVNET_TEST_POOL, fetchWhirlpool, getRpcUrl, type WhirlpoolState } from "./whirlpool";

export interface OwnedPosition {
  positionMint: string;
  whirlpool: string;
  cluster: Cluster;
  pair: string;
  tokenA: { symbol: string; image: string | null };
  tokenB: { symbol: string; image: string | null };
  feePct: number;
  price: number;
  lower: number;
  upper: number;
  /** Range bounds as % from today's price (what the planner takes). */
  lowerPct: number;
  upperPct: number;
  status: "in" | "edge" | "out";
  /** Where the price sits inside the range: 0 = lower bound, 1 = upper bound. */
  position: number;
  amountA: number;
  amountB: number;
  valueB: number;
  valueUsd: number | null;
  empty: boolean;
}

const KNOWN_DEVNET: Record<string, { a: string; b: string }> = { [DEVNET_TEST_POOL]: { a: "SOL", b: "devUSDC" } };

async function decimals(conn: Connection, mint: string): Promise<number> {
  const info = await conn.getParsedAccountInfo(new PublicKey(mint));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (info.value?.data as any)?.parsed?.info?.decimals ?? 0;
}

interface PoolInfo {
  state: WhirlpoolState;
  decA: number;
  decB: number;
  price: number;
  tokenA: { symbol: string; image: string | null };
  tokenB: { symbol: string; image: string | null };
  usdPerB: number | null;
}

async function poolInfo(conn: Connection, cluster: Cluster, addr: string, market: boolean): Promise<PoolInfo> {
  const state = await fetchWhirlpool(conn, addr);
  const [decA, decB] = await Promise.all([decimals(conn, state.mintA), decimals(conn, state.mintB)]);
  const price = currentPrice(state, decA, decB);
  const short = (m: string) => ({ symbol: m.slice(0, 4) + "…", image: null });
  let tokenA: PoolInfo["tokenA"] = short(state.mintA);
  let tokenB: PoolInfo["tokenB"] = short(state.mintB);
  let usdPerB: number | null = null;

  if (cluster === "devnet") {
    const k = KNOWN_DEVNET[addr];
    if (k) {
      tokenA = { symbol: k.a, image: null };
      tokenB = { symbol: k.b, image: null };
    }
  } else if (market) {
    try {
      const s = await getPool(addr);
      const meta = (m: string) => (s.base?.address === m ? s.base : s.quote?.address === m ? s.quote : null);
      const a = meta(state.mintA);
      const b = meta(state.mintB);
      if (a) tokenA = { symbol: a.symbol, image: a.image };
      if (b) tokenB = { symbol: b.symbol, image: b.image };
      const candles = await getHourlyCandles(addr, state.mintA);
      const last = candles[candles.length - 1];
      // usdA is token A in USD; price is B per A, so one B is worth usdA / price.
      if (last && last.usdA > 0 && last.c > 0) usdPerB = last.usdA / last.c;
    } catch {
      // Not on CoinGecko (or rate limited): show token amounts without a USD value.
    }
  }
  return { state, decA, decB, price, tokenA, tokenB, usdPerB };
}

/** `market: false` skips CoinGecko (names and USD values): range status needs only Solana. */
export async function loadPositions(owner: string, cluster: Cluster, { market = true }: { market?: boolean } = {}): Promise<OwnedPosition[]> {
  const rpc = createSolanaRpc(getRpcUrl(cluster));
  const deployment = cluster === "devnet" ? WhirlpoolDeployment.devnet : WhirlpoolDeployment.mainnet;
  const found = await fetchPositionsForOwner(rpc, address(owner), deployment);
  const positions = found.flatMap((p) => (p.isPositionBundle ? p.positions.map((x) => x.data) : [p.data]));
  if (!positions.length) return [];

  const conn = new Connection(getRpcUrl(cluster), "confirmed");
  const pools = new Map<string, Promise<PoolInfo>>();
  const getInfo = (w: string) => {
    if (!pools.has(w)) pools.set(w, poolInfo(conn, cluster, w, market));
    return pools.get(w)!;
  };

  const out = await Promise.all(
    positions.map(async (p): Promise<OwnedPosition | null> => {
      try {
        const info = await getInfo(p.whirlpool);
        const lower = tickToPrice(p.tickLowerIndex, info.decA, info.decB);
        const upper = tickToPrice(p.tickUpperIndex, info.decA, info.decB);
        const L = rawToHumanLiquidity(Number(p.liquidity), info.decA, info.decB);
        const amt = amountsForLiquidity(L, info.price, lower, upper);
        const valueB = amt.a * info.price + amt.b;
        const tick = info.state.tickCurrentIndex;
        const inside = tick >= p.tickLowerIndex && tick < p.tickUpperIndex;
        const pos = (Math.log(info.price) - Math.log(lower)) / (Math.log(upper) - Math.log(lower));
        const status: OwnedPosition["status"] = !inside ? "out" : pos < 0.15 || pos > 0.85 ? "edge" : "in";
        return {
          positionMint: p.positionMint,
          whirlpool: p.whirlpool,
          cluster,
          pair: `${info.tokenA.symbol}/${info.tokenB.symbol}`,
          tokenA: info.tokenA,
          tokenB: info.tokenB,
          feePct: info.state.feeRate * 100,
          price: info.price,
          lower,
          upper,
          lowerPct: (lower / info.price - 1) * 100,
          upperPct: (upper / info.price - 1) * 100,
          status,
          position: Math.max(0, Math.min(1, pos)),
          amountA: amt.a,
          amountB: amt.b,
          valueB,
          valueUsd: info.usdPerB != null ? valueB * info.usdPerB : null,
          empty: p.liquidity === BigInt(0),
        };
      } catch (e) {
        console.error("position:", p.positionMint, (e as Error).message);
        return null;
      }
    }),
  );
  return out
    .filter((x): x is OwnedPosition => x !== null)
    .sort((a, b) => Number(a.empty) - Number(b.empty) || (b.valueUsd ?? b.valueB) - (a.valueUsd ?? a.valueB));
}
