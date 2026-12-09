"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fillHourlyGaps, rollingWindows, runBacktest, type Strategy } from "@/lib/backtest";
import { pct, usd } from "@/lib/format";
import type { PoolBundle, PoolSummary } from "@/lib/types";

const DEX_NAMES: Record<string, string> = {
  orca: "Orca",
  raydium: "Raydium",
  "raydium-clmm": "Raydium CLMM",
  meteora: "Meteora DLMM",
  "meteora-damm-v2": "Meteora DAMM v2",
};

interface Row {
  pool: PoolSummary;
  bundle?: PoolBundle;
  error?: string;
}

export default function ComparePools({
  bundle,
  strategy,
  windowDays,
  holdDays,
}: {
  bundle: PoolBundle;
  strategy: Strategy;
  windowDays: number;
  holdDays: number;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOthers, setShowOthers] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/pair?a=${bundle.tokenA.address}&b=${bundle.tokenB.address}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        const pools: PoolSummary[] = j.pools;
        const initial: Row[] = pools.map((p) => ({ pool: p, bundle: p.address === bundle.address ? bundle : undefined }));
        if (cancelled) return;
        setRows(initial);
        // Load the other simulatable Orca pools (cap at 4 to stay light on API calls).
        const others = pools.filter((p) => p.simulatable && p.address !== bundle.address).slice(0, 4);
        await Promise.all(
          others.map(async (p) => {
            try {
              const res = await fetch(`/api/pool/${p.address}`);
              const data = await res.json();
              if (!res.ok) throw new Error(data.error);
              if (!cancelled) setRows((prev) => prev?.map((row) => (row.pool.address === p.address ? { ...row, bundle: data } : row)) ?? prev);
            } catch (e) {
              if (!cancelled)
                setRows((prev) => prev?.map((row) => (row.pool.address === p.address ? { ...row, error: (e as Error).message } : row)) ?? prev);
            }
          }),
        );
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bundle]);

  const computed = useMemo(
    () =>
      (rows ?? []).map((row) => {
        if (!row.bundle) return { ...row, sim: null };
        const b = row.bundle;
        const { candles } = fillHourlyGaps(b.candles);
        const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
        const n = candles.length;
        const r = runBacktest(candles, model, strategy, Math.max(0, n - windowDays * 24), n, false);
        const roll = rollingWindows(candles, model, strategy, holdDays);
        return { ...row, sim: r ? { r, roll, fee: b.chain.feeRate } : null };
      }),
    [rows, strategy, windowDays, holdDays],
  );

  const simulated = computed.filter((c) => c.sim);
  const best = simulated.reduce<(typeof simulated)[number] | null>(
    (acc, c) => (!acc || c.sim!.r.netVsHodlUsd > acc.sim!.r.netVsHodlUsd ? c : acc),
    null,
  );

  // Orca pools are replayed; pools on other DEXes are context only, so they stay folded away.
  const orcaRows = computed.filter((c) => c.pool.simulatable || c.pool.address === bundle.address);
  const otherRows = computed.filter((c) => !c.pool.simulatable && c.pool.address !== bundle.address);
  const visible = showOthers ? [...orcaRows, ...otherRows] : orcaRows;

  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4">
      <h3 className="font-medium">Same pair, other pools</h3>
      <p className="mt-0.5 text-xs text-ink-2">
        Your exact range and deposit replayed on every Orca Whirlpool for {bundle.tokenA.symbol}/{bundle.tokenB.symbol}. Pools on other
        DEXes are listed from CoinGecko for context.
      </p>
      {error && <p className="mt-3 text-sm text-critical">⚠ {error}</p>}
      {!rows && !error && <div className="mt-3 h-16 animate-pulse rounded-lg bg-surface-2" />}
      {rows && rows.length === 0 && (
        <p className="mt-3 text-sm text-ink-2">CoinGecko lists no other pools for this pair.</p>
      )}
      {rows && rows.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="py-2 pr-3 font-normal">Pool</th>
                <th className="px-3 py-2 text-right font-normal">Fee</th>
                <th className="px-3 py-2 text-right font-normal">Liquidity</th>
                <th className="px-3 py-2 text-right font-normal">Fees ({windowDays}d)</th>
                <th className="px-3 py-2 text-right font-normal">LP vs holding</th>
                <th className="py-2 pl-3 text-right font-normal">Beat hold ({holdDays}d windows)</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const isCurrent = c.pool.address === bundle.address;
                const isBest = best && c.pool.address === best.pool.address && simulated.length > 1;
                return (
                  <tr key={c.pool.address} className="border-t border-line">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        {c.pool.simulatable && !isCurrent ? (
                          <Link href={`/pool/${c.pool.address}?usd=${strategy.depositUsd}&lo=${strategy.lowerPct.toFixed(2)}&hi=${strategy.upperPct.toFixed(2)}`} className="hover:underline">
                            {DEX_NAMES[c.pool.dex] ?? c.pool.dex}
                          </Link>
                        ) : (
                          <span className={c.pool.simulatable ? "" : "text-ink-2"}>{DEX_NAMES[c.pool.dex] ?? c.pool.dex}</span>
                        )}
                        <span className="text-xs text-ink-3">{c.pool.address.slice(0, 4)}…</span>
                        {isCurrent && <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-ink-2">this pool</span>}
                        {isBest && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-ink">★ best for this range</span>}
                      </div>
                    </td>
                    <td className="tabular px-3 py-2.5 text-right">{c.sim ? pct(c.sim.fee * 100, 2) : "–"}</td>
                    <td className="tabular px-3 py-2.5 text-right">{usd(c.pool.tvlUsd, { compact: true })}</td>
                    <td className="tabular px-3 py-2.5 text-right">{c.sim ? usd(c.sim.r.feesUsd) : cellNote(c)}</td>
                    <td className="tabular px-3 py-2.5 text-right">{c.sim ? usd(c.sim.r.netVsHodlUsd, { sign: true }) : ""}</td>
                    <td className="tabular py-2.5 pl-3 text-right">{c.sim?.roll ? pct(c.sim.roll.beatHodlPct, 0) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {orcaRows.length === 1 && (
            <p className="mt-2 text-xs text-ink-3">This is the only Orca Whirlpool CoinGecko lists for this pair.</p>
          )}
          {otherRows.length > 0 && (
            <button
              onClick={() => setShowOthers((v) => !v)}
              className="mt-3 text-xs text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink"
            >
              {showOthers ? "Hide pools on other DEXes" : `Show ${otherRows.length} pools on other DEXes (liquidity only, not simulated)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function cellNote(c: Row) {
  if (c.error) return <span className="text-xs text-ink-3">unavailable</span>;
  if (!c.pool.simulatable) return <span className="text-xs text-ink-3">not simulated</span>;
  return <span className="inline-block h-3 w-12 animate-pulse rounded bg-surface-2" />;
}
