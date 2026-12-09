// Concentrated-liquidity math (Uniswap v3 / Orca Whirlpool model).
// Everything here works in "human" units: prices are token B per token A
// (decimals already applied) and liquidity is scaled to match.

export const TICK_BASE = 1.0001;

export function tickToPrice(tick: number, decA: number, decB: number): number {
  return Math.pow(TICK_BASE, tick) * Math.pow(10, decA - decB);
}

export function priceToTick(price: number, decA: number, decB: number): number {
  return Math.log(price / Math.pow(10, decA - decB)) / Math.log(TICK_BASE);
}

/** Raw (on-chain) liquidity -> human liquidity for the given decimals. */
export function rawToHumanLiquidity(raw: number, decA: number, decB: number): number {
  return raw / Math.pow(10, (decA + decB) / 2);
}

/** sqrtPrice from the Whirlpool account is Q64.64 fixed point. */
export function sqrtPriceX64ToPrice(sqrtPriceX64: bigint, decA: number, decB: number): number {
  const sqrt = Number(sqrtPriceX64) / 2 ** 64;
  return sqrt * sqrt * Math.pow(10, decA - decB);
}

/** Token amounts held by a position of liquidity L in range [pa, pb] at price p. */
export function amountsForLiquidity(L: number, p: number, pa: number, pb: number) {
  const sp = Math.sqrt(p);
  const sa = Math.sqrt(pa);
  const sb = Math.sqrt(pb);
  if (p <= pa) return { a: L * (1 / sa - 1 / sb), b: 0 };
  if (p >= pb) return { a: 0, b: L * (sb - sa) };
  return { a: L * (1 / sp - 1 / sb), b: L * (sp - sa) };
}

/** Value (in token B) of a position of liquidity L at price p. */
export function positionValueB(L: number, p: number, pa: number, pb: number): number {
  const { a, b } = amountsForLiquidity(L, p, pa, pb);
  return a * p + b;
}

/** Liquidity you get by depositing `valueB` (in token B terms) at price p into [pa, pb]. */
export function liquidityForValue(valueB: number, p: number, pa: number, pb: number): number {
  const perUnit = positionValueB(1, p, pa, pb);
  return perUnit > 0 ? valueB / perUnit : 0;
}
