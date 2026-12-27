// Replay engine: fees, impermanent loss, time in range and the rolling track record.
import { describe, expect, it } from "vitest";
import { type CandleIn, fillHourlyGaps, rollingWindows, runBacktest, suggestRanges, verdictFor } from "@/lib/backtest";

const HOUR = 3600;

/** Hourly candles following a price path; usdA = price so token B is worth $1. */
function candles(prices: number[], volumeUsd = 100_000): CandleIn[] {
  return prices.map((c, i) => {
    const o = i ? prices[i - 1] : c;
    return { t: 1_700_000_000 + i * HOUR, o, h: Math.max(o, c), l: Math.min(o, c), c, volumeUsd, usdA: c };
  });
}

// Pool with 1,000,000 units of liquidity everywhere, 0.30% fee, 13% protocol cut.
const model = { feeRate: 0.003, protocolFeeRate: 0.13, segments: [{ price: 0, liquidity: 1_000_000 }], mapPrice: 100 };
const strat = { lowerPct: -10, upperPct: 10, depositUsd: 1000 };

describe("runBacktest", () => {
  it("earns fees and has no impermanent loss when the price never moves", () => {
    const k = candles(Array(48).fill(100));
    const r = runBacktest(k, model, strat, 0, k.length)!;
    expect(r.timeInRangePct).toBe(100);
    expect(r.ilUsd).toBeCloseTo(0, 6);
    expect(r.feesUsd).toBeGreaterThan(0);
    expect(r.netVsHodlUsd).toBeCloseTo(r.feesUsd, 6);
  });

  it("earns nothing while out of range", () => {
    const k = candles([100, ...Array(47).fill(150)]); // jumps above the +10% bound and stays
    const r = runBacktest(k, model, strat, 0, k.length)!;
    expect(r.timeInRangePct).toBeLessThan(5);
    expect(r.longestOutOfRangeHours).toBe(47);
    expect(r.ilUsd).toBeLessThan(0); // sold the rising token on the way up
  });

  it("fees scale with volume and with the LP's share of liquidity", () => {
    const flat = Array(24).fill(100);
    const low = runBacktest(candles(flat, 50_000), model, strat, 0, 24)!;
    const high = runBacktest(candles(flat, 100_000), model, strat, 0, 24)!;
    expect(high.feesUsd).toBeCloseTo(low.feesUsd * 2, 6);

    const crowded = { ...model, segments: [{ price: 0, liquidity: 10_000_000 }] };
    const lessShare = runBacktest(candles(flat), crowded, strat, 0, 24)!;
    expect(lessShare.feesUsd).toBeLessThan(high.feesUsd);
  });

  it("charges the protocol's cut of the fee", () => {
    const k = candles(Array(24).fill(100));
    const noCut = runBacktest(k, { ...model, protocolFeeRate: 0 }, strat, 0, 24)!;
    const cut = runBacktest(k, model, strat, 0, 24)!;
    expect(cut.feesUsd / noCut.feesUsd).toBeCloseTo(0.87, 2);
  });

  it("rejects an invalid range", () => {
    const k = candles(Array(24).fill(100));
    expect(runBacktest(k, model, { ...strat, lowerPct: 5, upperPct: 1 }, 0, 24)).toBeNull();
  });
});

describe("fillHourlyGaps", () => {
  it("fills missing hours flat with zero volume", () => {
    const k = candles([100, 101, 102]);
    const gapped = [k[0], { ...k[2], t: k[0].t + 3 * HOUR }];
    const { candles: out, gapHours } = fillHourlyGaps(gapped);
    expect(gapHours).toBe(2);
    expect(out).toHaveLength(4);
    expect(out[1]).toMatchObject({ c: 100, volumeUsd: 0 });
  });
});

describe("rolling track record and verdict", () => {
  it("a calm, busy pool beats holding in every window and looks reasonable", () => {
    const calm = candles(Array.from({ length: 24 * 20 }, (_, i) => 100 + Math.sin(i / 6)));
    const roll = rollingWindows(calm, model, strat, 7)!;
    expect(roll.windows).toBe(14);
    expect(roll.beatHodlPct).toBe(100);
    expect(verdictFor(roll).verdict).toBe("good");
  });

  it("a pool that trends out of range loses to holding and is high risk", () => {
    const trend = candles(Array.from({ length: 24 * 20 }, (_, i) => 100 * Math.pow(1.004, i)), 1_000);
    const roll = rollingWindows(trend, model, strat, 7)!;
    expect(roll.beatHodlPct).toBeLessThan(40);
    expect(verdictFor(roll).verdict).toBe("high");
  });

  it("suggested ranges get wider from tight to wide", () => {
    const k = candles(Array.from({ length: 24 * 30 }, (_, i) => 100 + 3 * Math.sin(i / 5)));
    const [tight, balanced, wide] = suggestRanges(k, 7);
    expect(tight.upperPct).toBeLessThan(balanced.upperPct);
    expect(balanced.upperPct).toBeLessThan(wide.upperPct);
    expect(wide.lowerPct).toBeGreaterThan(-100);
  });
});
