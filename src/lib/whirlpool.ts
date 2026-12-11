// Reads Orca Whirlpool state straight from Solana: pool account + tick arrays.
// Server-only (uses the RPC URL from the environment).
import "server-only";
import { Connection, PublicKey } from "@solana/web3.js";
import { amountsForLiquidity, rawToHumanLiquidity, sqrtPriceX64ToPrice, tickToPrice } from "./clmm";

export const WHIRLPOOL_PROGRAM_ID = new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc");
const TICKS_PER_ARRAY = 88;
const FIXED_TICK_ARRAY_SIZE = 9988; // 8 + 4 + 88 * 113 + 32
const POSITION_SIZE = 216;
const WHIRLPOOL_SIZE = 653;
/** Tick arrays loaded on each side of the current one (getMultipleAccounts allows 100). */
const ARRAYS_EACH_SIDE = 15;

export type Cluster = "mainnet" | "devnet";

export function getRpcUrl(cluster: Cluster = "mainnet"): string {
  if (cluster === "devnet") return process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com";
  return process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
}

export function parseCluster(v: unknown): Cluster | null {
  if (v == null || v === "" || v === "mainnet") return "mainnet";
  return v === "devnet" ? "devnet" : null;
}

/** Orca's devnet SOL/devUSDC Whirlpool, used for free test transactions. */
export const DEVNET_TEST_POOL = "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt";

export function getConnection(): Connection {
  return new Connection(getRpcUrl(), "confirmed");
}

const ZERO = BigInt(0);
const B64 = BigInt(64);
const U128_RANGE = BigInt(2) ** BigInt(128);
const I128_MIN_ABS = BigInt(2) ** BigInt(127);

function readU128(buf: Buffer, off: number): bigint {
  return buf.readBigUInt64LE(off) + (buf.readBigUInt64LE(off + 8) << B64);
}

function readI128(buf: Buffer, off: number): bigint {
  const v = readU128(buf, off);
  return v >= I128_MIN_ABS ? v - U128_RANGE : v;
}

export interface WhirlpoolState {
  address: string;
  tickSpacing: number;
  /** LP fee before protocol cut, as a fraction (e.g. 0.0004 = 0.04%). */
  feeRate: number;
  /** Share of the fee that goes to the protocol, as a fraction. */
  protocolFeeRate: number;
  liquidityRaw: string;
  sqrtPriceX64: string;
  tickCurrentIndex: number;
  mintA: string;
  mintB: string;
  vaultA: string;
  vaultB: string;
}

export function parseWhirlpool(address: string, data: Buffer): WhirlpoolState {
  if (data.length !== WHIRLPOOL_SIZE) throw new Error(`Not a Whirlpool account (size ${data.length})`);
  return {
    address,
    tickSpacing: data.readUInt16LE(41),
    feeRate: data.readUInt16LE(45) / 1_000_000, // stored in hundredths of a basis point
    protocolFeeRate: data.readUInt16LE(47) / 10_000, // stored in basis points
    liquidityRaw: readU128(data, 49).toString(),
    sqrtPriceX64: readU128(data, 65).toString(),
    tickCurrentIndex: data.readInt32LE(81),
    mintA: new PublicKey(data.subarray(101, 133)).toBase58(),
    vaultA: new PublicKey(data.subarray(133, 165)).toBase58(),
    mintB: new PublicKey(data.subarray(181, 213)).toBase58(),
    vaultB: new PublicKey(data.subarray(213, 245)).toBase58(),
  };
}

function tickArrayAddress(pool: PublicKey, startTick: number): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("tick_array"), pool.toBuffer(), Buffer.from(startTick.toString())],
    WHIRLPOOL_PROGRAM_ID,
  )[0];
}

/** Returns [tickIndex, liquidityNet] for every initialized tick in a tick array account. */
function parseTickArray(data: Buffer, tickSpacing: number): Array<[number, bigint]> {
  const out: Array<[number, bigint]> = [];
  const start = data.readInt32LE(8);
  if (data.length === FIXED_TICK_ARRAY_SIZE) {
    // Fixed layout: disc(8) start(4) ticks[88]{initialized u8, liquidityNet i128, ...}(113 each) whirlpool(32)
    for (let i = 0; i < TICKS_PER_ARRAY; i++) {
      const off = 12 + i * 113;
      if (data[off] === 1) out.push([i, readI128(data, off + 1)]);
    }
  } else {
    // Dynamic layout: disc(8) start(4) whirlpool(32) bitmap(16) then 88 x enum{0 | 1 + 112 bytes}
    let off = 8 + 4 + 32 + 16;
    for (let i = 0; i < TICKS_PER_ARRAY; i++) {
      const tag = data[off];
      off += 1;
      if (tag === 1) {
        out.push([i, readI128(data, off)]);
        off += 112;
      }
    }
  }
  // Slot i of a tick array holds tick `start + i * tickSpacing`.
  return out.map(([i, net]) => [start + i * tickSpacing, net]);
}

export interface LiquiditySegment {
  /** Lower tick of the segment; it applies until the next segment's tick. */
  tick: number;
  price: number;
  /** Active liquidity in human units. */
  liquidity: number;
}

export interface LiquidityMap {
  segments: LiquiditySegment[];
  /** Price range covered by the tick arrays we loaded. Outside it the map is extrapolated. */
  coveredMinPrice: number;
  coveredMaxPrice: number;
  tickArraysLoaded: number;
  initializedTicks: number;
  /** True when every tick array of the pool was loaded (not just a window). */
  complete: boolean;
}

/**
 * Rebuilds active liquidity at every price level around the current price by walking
 * initialized ticks out from the pool's current liquidity.
 */
export async function loadLiquidityMap(
  conn: Connection,
  pool: WhirlpoolState,
  decA: number,
  decB: number,
): Promise<LiquidityMap> {
  const poolKey = new PublicKey(pool.address);
  const span = TICKS_PER_ARRAY * pool.tickSpacing;
  const currentStart = Math.floor(pool.tickCurrentIndex / span) * span;

  // Preferred: every tick array the pool owns (fixed + dynamic layouts) -> complete map.
  // Fallback: a window of arrays around the current price, by PDA.
  let datas: Buffer[];
  let complete = true;
  try {
    const [fixed, dynamic] = await Promise.all([
      conn.getProgramAccounts(WHIRLPOOL_PROGRAM_ID, {
        filters: [{ dataSize: FIXED_TICK_ARRAY_SIZE }, { memcmp: { offset: 9956, bytes: pool.address } }],
      }),
      conn.getProgramAccounts(WHIRLPOOL_PROGRAM_ID, {
        filters: [{ memcmp: { offset: 12, bytes: pool.address } }],
      }),
    ]);
    datas = [...fixed, ...dynamic].map((a) => a.account.data as Buffer);
  } catch {
    complete = false;
    const starts: number[] = [];
    for (let i = -ARRAYS_EACH_SIDE; i <= ARRAYS_EACH_SIDE; i++) starts.push(currentStart + i * span);
    const accounts = await conn.getMultipleAccountsInfo(starts.map((s) => tickArrayAddress(poolKey, s)));
    datas = accounts.filter((a) => a && a.owner.equals(WHIRLPOOL_PROGRAM_ID)).map((a) => a!.data as Buffer);
  }

  const ticks = new Map<number, bigint>();
  let minStart = Infinity;
  let maxStart = -Infinity;
  for (const d of datas) {
    const s = d.readInt32LE(8);
    minStart = Math.min(minStart, s);
    maxStart = Math.max(maxStart, s);
    for (const [t, net] of parseTickArray(d, pool.tickSpacing)) ticks.set(t, net);
  }
  const loaded = datas.length;
  const starts = [minStart];

  const sorted = [...ticks.keys()].sort((a, b) => a - b);
  const current = pool.tickCurrentIndex;
  const L0 = BigInt(pool.liquidityRaw);
  const raw: Array<{ tick: number; liq: bigint }> = [];

  // Segment containing the current price starts at the highest initialized tick <= current.
  const below = sorted.filter((t) => t <= current);
  const above = sorted.filter((t) => t > current);

  // Walk down: liquidity below tick t = liquidity above t - liquidityNet(t).
  let liq = L0;
  const down: Array<{ tick: number; liq: bigint }> = [];
  for (let i = below.length - 1; i >= 0; i--) {
    const t = below[i];
    down.push({ tick: t, liq }); // segment [t, next) has `liq`
    liq = liq - (ticks.get(t) ?? ZERO);
  }
  const lowestStart = starts[0];
  raw.push({ tick: lowestStart, liq }); // whatever remains below the lowest initialized tick
  raw.push(...down.reverse());

  // Walk up: crossing tick t upward adds liquidityNet(t).
  liq = L0;
  for (const t of above) {
    liq = liq + (ticks.get(t) ?? ZERO);
    raw.push({ tick: t, liq });
  }

  const segments = raw.map(({ tick, liq }) => ({
    tick,
    price: tickToPrice(tick, decA, decB),
    liquidity: rawToHumanLiquidity(Number(liq < ZERO ? ZERO : liq), decA, decB),
  }));

  return {
    segments,
    coveredMinPrice: tickToPrice(minStart, decA, decB),
    coveredMaxPrice: tickToPrice(maxStart + span, decA, decB),
    tickArraysLoaded: loaded,
    initializedTicks: sorted.length,
    complete,
  };
}

export async function fetchWhirlpool(conn: Connection, address: string): Promise<WhirlpoolState> {
  const key = new PublicKey(address);
  const acc = await conn.getAccountInfo(key);
  if (!acc) throw new Error("Pool account not found on Solana");
  if (!acc.owner.equals(WHIRLPOOL_PROGRAM_ID)) throw new Error("Not an Orca Whirlpool (owner mismatch)");
  return parseWhirlpool(address, acc.data as Buffer);
}

export async function fetchVaultBalances(conn: Connection, pool: WhirlpoolState) {
  const [a, b] = await Promise.all([
    conn.getTokenAccountBalance(new PublicKey(pool.vaultA)),
    conn.getTokenAccountBalance(new PublicKey(pool.vaultB)),
  ]);
  return { a: a.value.uiAmount ?? 0, b: b.value.uiAmount ?? 0 };
}

export function currentPrice(pool: WhirlpoolState, decA: number, decB: number): number {
  return sqrtPriceX64ToPrice(BigInt(pool.sqrtPriceX64), decA, decB);
}

/**
 * Independent check of the liquidity map: reads every Position account of the pool
 * (only liquidity and tick bounds, 24 bytes each) and sums the tokens they hold at `price`.
 * Returns null if the RPC refuses the scan.
 */
export async function sumPositions(
  conn: Connection,
  pool: WhirlpoolState,
  decA: number,
  decB: number,
  price: number,
): Promise<{ positions: number; amountA: number; amountB: number } | null> {
  try {
    const accs = await conn.getProgramAccounts(WHIRLPOOL_PROGRAM_ID, {
      dataSlice: { offset: 72, length: 24 },
      filters: [{ dataSize: POSITION_SIZE }, { memcmp: { offset: 8, bytes: pool.address } }],
    });
    let amountA = 0;
    let amountB = 0;
    let positions = 0;
    for (const { account } of accs) {
      const d = account.data as Buffer;
      const raw = readU128(d, 0);
      if (raw === ZERO) continue;
      positions++;
      const L = rawToHumanLiquidity(Number(raw), decA, decB);
      const amt = amountsForLiquidity(L, price, tickToPrice(d.readInt32LE(16), decA, decB), tickToPrice(d.readInt32LE(20), decA, decB));
      amountA += amt.a;
      amountB += amt.b;
    }
    return { positions, amountA, amountB };
  } catch {
    return null;
  }
}

