// Range finder: the "most robust" pick must not reward a single lucky cell.
import { describe, expect, it } from "vitest";
import { type GridCell, type RangeGrid, robustBest } from "@/lib/rangeGrid";

function grid(values: number[][]): RangeGrid {
  const cells: (GridCell | null)[][] = values.map((row, i) =>
    row.map((v, j) => ({
      i,
      j,
      lowerPct: -(i + 1),
      upperPct: j + 1,
      windows: 35,
      beatHodlPct: v,
      medianNetVsHodlPct: v / 100,
      worstNetVsHodlPct: -1,
      medianFeeAprPct: 50,
      medianTimeInRangePct: 80,
    })),
  );
  return { holdDays: 7, sigmaPct: 5, lowers: values.map((_, i) => -(i + 1)), uppers: values[0].map((_, j) => j + 1), cells };
}

describe("robustBest", () => {
  it("prefers a strong neighbourhood over an isolated spike", () => {
    const g = grid([
      [10, 10, 10, 60, 62],
      [10, 95, 10, 61, 63],
      [10, 10, 10, 60, 62],
    ]);
    const best = robustBest(g, "beat")!;
    expect(best.cell.beatHodlPct).not.toBe(95);
    expect(best.cell.j).toBeGreaterThanOrEqual(3);
  });

  it("returns null for an empty grid", () => {
    expect(robustBest({ holdDays: 7, sigmaPct: 5, lowers: [], uppers: [], cells: [] }, "beat")).toBeNull();
  });
});
