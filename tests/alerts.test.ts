import { describe, expect, it } from "vitest";
import { diffPositions, type PositionNow } from "@/lib/alerts/diff";

const pos = (mint: string, status: PositionNow["status"], pair = "SOL/USDC"): PositionNow => ({
  positionMint: mint,
  whirlpool: "pool",
  pair,
  status,
  price: 150,
  lower: 140,
  upper: 160,
});

describe("diffPositions", () => {
  it("records a first look without messages", () => {
    const { events, memo } = diffPositions(null, [pos("a", "out"), pos("b", "in")]);
    expect(events).toEqual([]);
    expect(memo).toEqual({ a: { pair: "SOL/USDC", status: "out" }, b: { pair: "SOL/USDC", status: "in" } });
  });

  it("alerts on in → edge, edge → out and out → in, but not edge → in", () => {
    const prev = {
      a: { pair: "SOL/USDC", status: "in" as const },
      b: { pair: "SOL/USDC", status: "edge" as const },
      c: { pair: "SOL/USDC", status: "out" as const },
      d: { pair: "SOL/USDC", status: "edge" as const },
    };
    const { events } = diffPositions(prev, [pos("a", "edge"), pos("b", "out"), pos("c", "in"), pos("d", "in")]);
    expect(events.map((e) => [e.position.positionMint, e.kind])).toEqual([
      ["a", "edge"],
      ["b", "out"],
      ["c", "back"],
    ]);
  });

  it("goes straight from in to out", () => {
    const { events } = diffPositions({ a: { pair: "SOL/USDC", status: "in" } }, [pos("a", "out")]);
    expect(events.map((e) => e.kind)).toEqual(["out"]);
  });

  it("keeps the remembered pair name when only mint addresses are known", () => {
    const { events, memo } = diffPositions({ a: { pair: "JUP/SOL", status: "in" } }, [pos("a", "out", "JUPy…/So11…")]);
    expect(events[0].position.pair).toBe("JUP/SOL");
    expect(memo.a.pair).toBe("JUP/SOL");
  });

  it("drops closed positions from the memo", () => {
    const { memo } = diffPositions({ gone: { pair: "SOL/USDC", status: "in" } }, [pos("a", "in")]);
    expect(Object.keys(memo)).toEqual(["a"]);
  });
});
