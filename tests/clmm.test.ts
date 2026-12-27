// Concentrated-liquidity math: the formulas every replay depends on.
import { describe, expect, it } from "vitest";
import { amountsForLiquidity, liquidityForValue, positionValueB, priceToTick, sqrtPriceX64ToPrice, tickToPrice } from "@/lib/clmm";

describe("ticks and prices", () => {
  it("tick 0 is price 1 when decimals match", () => {
    expect(tickToPrice(0, 6, 6)).toBe(1);
  });

  it("applies the decimal shift (SOL 9 / USDC 6)", () => {
    // 1.0001^tick * 10^(9-6)
    expect(tickToPrice(0, 9, 6)).toBeCloseTo(1000, 9);
  });

  it("priceToTick inverts tickToPrice", () => {
    for (const tick of [-443636, -39232, -1, 0, 1, 36672, 443636]) {
      expect(priceToTick(tickToPrice(tick, 9, 6), 9, 6)).toBeCloseTo(tick, 4);
    }
  });

  it("reads a Q64.64 sqrtPrice", () => {
    const two64 = BigInt(2) ** BigInt(64);
    expect(sqrtPriceX64ToPrice(two64, 6, 6)).toBe(1); // sqrt = 1
    expect(sqrtPriceX64ToPrice(two64 * BigInt(3), 6, 6)).toBeCloseTo(9, 9); // sqrt = 3
  });
});

describe("position amounts", () => {
  const [pa, pb] = [80, 120];

  it("holds only token A below the range and only token B above it", () => {
    const below = amountsForLiquidity(1000, 50, pa, pb);
    expect(below.b).toBe(0);
    expect(below.a).toBeGreaterThan(0);
    const above = amountsForLiquidity(1000, 200, pa, pb);
    expect(above.a).toBe(0);
    expect(above.b).toBeGreaterThan(0);
  });

  it("is continuous at the range edges", () => {
    const L = 1234;
    const atLower = amountsForLiquidity(L, pa, pa, pb);
    const justInside = amountsForLiquidity(L, pa * (1 + 1e-9), pa, pb);
    expect(justInside.a).toBeCloseTo(atLower.a, 5);
    expect(justInside.b).toBeCloseTo(0, 4); // L * (sqrt(p) - sqrt(pa)) ~ 5e-6 here
  });

  it("liquidityForValue is the inverse of positionValueB", () => {
    for (const p of [70, 80, 95, 100, 119, 150]) {
      const L = liquidityForValue(1000, p, pa, pb);
      expect(positionValueB(L, p, pa, pb)).toBeCloseTo(1000, 6);
    }
  });

  it("a position is worth less than holding after a move (impermanent loss)", () => {
    const p0 = 100;
    const L = liquidityForValue(1000, p0, pa, pb);
    const start = amountsForLiquidity(L, p0, pa, pb);
    for (const p1 of [85, 115]) {
      const hold = start.a * p1 + start.b;
      expect(positionValueB(L, p1, pa, pb)).toBeLessThan(hold);
    }
  });
});
