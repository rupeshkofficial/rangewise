"use client";

import { CoinGeckoLink } from "./Attribution";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usd } from "@/lib/format";
import type { PoolSummary } from "@/lib/types";
import TokenPair from "./TokenPair";

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default function PoolPicker() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [pools, setPools] = useState<PoolSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(term ? `/api/pools?q=${encodeURIComponent(term)}` : "/api/pools", { signal: ctrl.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load pools");
        setPools(json.pools);
      } catch (e) {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Could not load pools");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, term ? 350 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  return (
    <section className="card">
      <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-medium">Choose an Orca pool</h2>
          <p className="text-sm text-ink-2">{q.trim() ? "Search results" : "Top Orca pools by 24h volume"}</p>
        </div>
        <form
          className="w-full md:w-96"
          onSubmit={(e) => {
            e.preventDefault();
            if (ADDRESS.test(q.trim())) router.push(`/pool/${q.trim()}`);
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a token (SOL, JUP, BONK) or paste a pool address"
            aria-label="Search pools"
            className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-3 focus:border-accent"
          />
        </form>
      </div>

      {error && <p className="p-4 text-sm text-critical">⚠ {error}</p>}
      {!error && pools && pools.length === 0 && !loading && (
        <p className="p-4 text-sm text-ink-2">No Orca pools found. Try another token, or paste a Whirlpool address and press Enter.</p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-3">
              <th className="px-4 py-2.5 font-normal">Pool</th>
              <th className="px-4 py-2.5 text-right font-normal">Liquidity</th>
              <th className="px-4 py-2.5 text-right font-normal">24h volume</th>
              <th className="hidden px-4 py-2.5 text-right font-normal md:table-cell">Volume / liquidity</th>
              <th className="hidden px-4 py-2.5 sm:table-cell" />
            </tr>
          </thead>
          <tbody className={loading ? "opacity-50" : ""}>
            {(pools ?? []).slice(0, 15).map((p) => (
              <tr key={p.address} className="border-t border-line hover:bg-surface-2">
                <td className="px-4 py-3">
                  <Link href={`/pool/${p.address}`} className="flex items-center gap-3">
                    <TokenPair a={p.base} b={p.quote} />
                    <span className="font-medium">{p.name}</span>
                  </Link>
                </td>
                <td className="tabular px-4 py-3 text-right">{usd(p.tvlUsd, { compact: true })}</td>
                <td className="tabular px-4 py-3 text-right">{usd(p.volume24hUsd, { compact: true })}</td>
                <td className="tabular hidden px-4 py-3 text-right text-ink-2 md:table-cell">
                  {p.tvlUsd > 0 ? (p.volume24hUsd / p.tvlUsd).toFixed(2) + "×" : "–"}
                </td>
                <td className="hidden px-4 py-3 text-right sm:table-cell">
                  <Link href={`/pool/${p.address}`} className="whitespace-nowrap rounded-lg bg-surface-2 px-3 py-1.5 text-xs hover:bg-line">
                    Plan range →
                  </Link>
                </td>
              </tr>
            ))}
            {!pools &&
              !error &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-t border-line">
                  <td colSpan={5} className="px-4 py-4">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-surface-2" />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-xs text-ink-3">
        Data provided by <CoinGeckoLink />: pool list, liquidity and 24h volume.
      </p>
    </section>
  );
}
