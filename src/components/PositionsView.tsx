"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { num, price as fmtPrice, usd } from "@/lib/format";
import type { OwnedPosition } from "@/lib/positions";
import { CoinGeckoLink } from "./Attribution";
import TokenPair from "./TokenPair";

const WalletMultiButton = dynamic(async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton, { ssr: false });

type Cluster = "mainnet" | "devnet";
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const STATUS = {
  in: { icon: "✓", label: "In range, earning fees", c: "var(--good)" },
  edge: { icon: "!", label: "Near the edge of its range", c: "var(--warning)" },
  out: { icon: "✕", label: "Out of range, earning nothing", c: "var(--critical)" },
} as const;

export default function PositionsView() {
  const { publicKey } = useWallet();
  const [cluster, setCluster] = useState<Cluster>("mainnet");
  const [input, setInput] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const [data, setData] = useState<OwnedPosition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // A connected wallet fills the address in; it can still be replaced by any pasted address.
  const walletAddr = publicKey?.toBase58() ?? null;
  const activeOwner = owner ?? walletAddr;

  const load = useCallback(async (who: string, cl: Cluster) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/positions?owner=${who}&cluster=${cl}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not load positions");
      setData(j.positions);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "Could not load positions");
    } finally {
      setLoading(false);
    }
  }, []);

  // Shareable links: /positions?owner=<wallet>&cluster=devnet
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const o = q.get("owner");
    const c = q.get("cluster");
    const t = setTimeout(() => {
      if (c === "devnet" || c === "mainnet") setCluster(c);
      if (o && ADDRESS.test(o)) {
        setOwner(o);
        setInput(o);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Keep the address bar in sync so the view can be shared.
  useEffect(() => {
    if (!activeOwner) return;
    const url = `/positions?owner=${activeOwner}${cluster === "devnet" ? "&cluster=devnet" : ""}`;
    window.history.replaceState(null, "", url);
  }, [activeOwner, cluster]);

  useEffect(() => {
    if (!activeOwner) return;
    const t = setTimeout(() => load(activeOwner, cluster), 0);
    return () => clearTimeout(t);
  }, [activeOwner, cluster, load]);

  const live = (data ?? []).filter((p) => !p.empty);
  const totalUsd = live.reduce((s, p) => s + (p.valueUsd ?? 0), 0);
  const priced = live.some((p) => p.valueUsd != null);
  // Without USD prices (devnet), still total the value when every position shares a quote token.
  const quotes = new Set(live.map((p) => p.tokenB.symbol));
  const totalB = quotes.size === 1 ? `${num(live.reduce((s, p) => s + p.valueB, 0), 2)} ${[...quotes][0]}` : "–";
  const counts = { in: live.filter((p) => p.status === "in").length, edge: live.filter((p) => p.status === "edge").length, out: live.filter((p) => p.status === "out").length };

  return (
    <div className="space-y-6">
      <div className="card flex flex-col gap-4 p-5 md:flex-row md:items-end md:justify-between">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-xl border border-line bg-surface-2 p-1 text-sm" role="group" aria-label="Network">
              {(["mainnet", "devnet"] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCluster(c)}
                  aria-pressed={cluster === c}
                  className={`rounded-lg px-3 py-1.5 transition ${cluster === c ? "bg-surface-1 font-medium text-ink shadow-sm" : "text-ink-2 hover:text-ink"}`}
                >
                  {c === "mainnet" ? "Mainnet" : "Devnet"}
                </button>
              ))}
            </div>
            <WalletMultiButton />
          </div>
          <form
            className="flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = input.trim();
              if (ADDRESS.test(v)) setOwner(v);
              else setError("That doesn't look like a Solana wallet address.");
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="…or paste any wallet address"
              aria-label="Wallet address"
              className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 font-mono text-sm outline-none placeholder:font-sans placeholder:text-ink-3 focus:border-accent"
            />
            <button className="rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:opacity-90">Check</button>
          </form>
        </div>
        {activeOwner && (
          <p className="text-xs text-ink-3">
            Showing{" "}
            <a
              className="font-mono text-ink-2 underline decoration-line"
              href={`https://solscan.io/account/${activeOwner}${cluster === "devnet" ? "?cluster=devnet" : ""}`}
              target="_blank"
              rel="noreferrer"
            >
              {activeOwner.slice(0, 4)}…{activeOwner.slice(-4)}
            </a>{" "}
            on {cluster}
            {owner && walletAddr && owner !== walletAddr && (
              <button className="ml-2 text-accent hover:underline" onClick={() => setOwner(null)}>
                use my wallet
              </button>
            )}
          </p>
        )}
      </div>

      {error && <p className="card p-4 text-sm text-critical">⚠ {error}</p>}

      {!activeOwner && !error && (
        <div className="card grid place-items-center px-6 py-16 text-center">
          <div className="text-4xl" aria-hidden>
            ◎
          </div>
          <h2 className="mt-3 text-xl font-semibold">Connect a wallet to see your positions</h2>
          <p className="mt-2 max-w-md text-sm text-ink-2">
            Or paste any wallet address. Reading positions is free and needs no signature: RangeWise only reads public data from Solana.
          </p>
        </div>
      )}

      {activeOwner && (loading || data) && (
        <>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
            <Stat k="Open positions" v={loading ? null : String(live.length)} />
            <Stat k={cluster === "devnet" ? "Value (test tokens)" : "Value now"} v={loading ? null : priced ? usd(totalUsd) : totalB} />
            <Stat k="In range" v={loading ? null : String(counts.in + counts.edge)} tone="var(--good)" />
            <Stat k="Out of range" v={loading ? null : String(counts.out)} tone={counts.out ? "var(--critical)" : undefined} />
          </div>

          {cluster === "mainnet" && !loading && <AlertsCta owner={activeOwner} />}

          {loading && (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1].map((i) => (
                <div key={i} className="card h-52 animate-pulse" />
              ))}
            </div>
          )}

          {!loading && data && live.length === 0 && (
            <div className="card px-6 py-12 text-center">
              <h2 className="text-lg font-semibold">No open Orca positions on {cluster}</h2>
              <p className="mt-2 text-sm text-ink-2">
                {cluster === "mainnet" ? "Try Devnet if you opened a test position, or " : ""}
                <Link href="/board" className="text-accent hover:underline">
                  find a range on the Range Board
                </Link>
                .
              </p>
            </div>
          )}

          {!loading && live.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {live.map((p) => (
                <PositionCard key={p.positionMint} p={p} />
              ))}
            </div>
          )}
        </>
      )}

      <p className="text-xs text-ink-3">
        Positions, ranges and amounts read from Solana with Orca&apos;s SDK. USD values from <CoinGeckoLink /> hourly prices. Uncollected fees
        aren&apos;t included.
      </p>
    </div>
  );
}

function AlertsCta({ owner }: { owner: string }) {
  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-lg" aria-hidden>
          🔔
        </span>
        <div>
          <div className="font-semibold">Get a Telegram message when a position leaves its range</div>
          <div className="text-sm text-ink-2">Free and read-only: no keys, no signatures. Checked about every 10 minutes.</div>
        </div>
      </div>
      <a
        href={`https://t.me/rualgbot?start=${owner}`}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 rounded-xl bg-[#229ED9] px-4 py-2.5 text-center text-sm font-medium text-white transition hover:brightness-110"
      >
        Alert me on Telegram
      </a>
    </div>
  );
}

function Stat({ k, v, tone }: { k: string; v: string | null; tone?: string }) {
  return (
    <div className="bg-surface-1 px-5 py-4">
      <div className="text-2xl font-semibold tracking-tight" style={tone ? { color: tone } : undefined}>
        {v ?? <span className="inline-block h-7 w-14 animate-pulse rounded bg-surface-2" />}
      </div>
      <div className="mt-0.5 text-xs text-ink-3">{k}</div>
    </div>
  );
}

function PositionCard({ p }: { p: OwnedPosition }) {
  const s = STATUS[p.status];
  const solscan = `https://solscan.io/token/${p.positionMint}${p.cluster === "devnet" ? "?cluster=devnet" : ""}`;
  const canPlan = p.cluster === "mainnet" && p.status !== "out";
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-3">
          <TokenPair a={p.tokenA} b={p.tokenB} size={26} />
          <div>
            <div className="font-semibold">{p.pair}</div>
            <div className="text-[11px] text-ink-3">
              Orca Whirlpool · {p.feePct.toFixed(2)}% fee{p.cluster === "devnet" ? " · devnet" : ""}
            </div>
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
          style={{ color: s.c, background: `color-mix(in oklab, ${s.c} 12%, transparent)` }}
        >
          <span aria-hidden>{s.icon}</span>
          {s.label}
        </span>
      </div>

      <div className="px-5 pt-5">
        <RangeBar p={p} />
      </div>

      <div className="grid grid-cols-2 gap-4 px-5 py-4 text-sm">
        <div>
          <div className="text-[11px] text-ink-3">Holding now</div>
          <div className="tabular mt-0.5">
            {num(p.amountA, 4)} {p.tokenA.symbol}
          </div>
          <div className="tabular">
            {num(p.amountB, 4)} {p.tokenB.symbol}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-ink-3">Value</div>
          <div className="tabular mt-0.5 text-lg font-semibold">
            {p.valueUsd != null ? usd(p.valueUsd) : `${num(p.valueB, 2)} ${p.tokenB.symbol}`}
          </div>
          <div className="tabular text-[11px] text-ink-3">
            range {p.lowerPct.toFixed(1)}% / +{p.upperPct.toFixed(1)}% from price
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/50 px-5 py-3 text-xs">
        {canPlan ? (
          <Link
            href={`/pool/${p.whirlpool}?usd=1000&lo=${p.lowerPct.toFixed(2)}&hi=${p.upperPct.toFixed(2)}&days=7`}
            className="font-medium text-accent hover:underline"
          >
            Has this range beaten holding? Replay it →
          </Link>
        ) : (
          <span className="text-ink-3">{p.cluster === "devnet" ? "Test position (no market history on devnet)" : "Out of range: re-plan around today's price"}</span>
        )}
        <a href={solscan} target="_blank" rel="noreferrer" className="text-ink-2 hover:text-ink">
          Solscan ↗
        </a>
      </div>
    </div>
  );
}

/** The range as a bar, with today's price marked. */
function RangeBar({ p }: { p: OwnedPosition }) {
  // Show the range in the middle 60% so an out-of-range price still fits on the bar.
  const raw = (Math.log(p.price) - Math.log(p.lower)) / (Math.log(p.upper) - Math.log(p.lower));
  const x = 20 + Math.max(-0.3, Math.min(1.3, raw)) * 60;
  const s = STATUS[p.status];
  return (
    <div>
      <div className="relative h-9">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-2" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent/70" style={{ left: "20%", width: "60%" }} />
        <div className="absolute top-0 flex h-9 -translate-x-1/2 flex-col items-center" style={{ left: `${x}%` }}>
          <span className="h-9 w-0.5 rounded-full" style={{ background: s.c }} />
        </div>
        <span
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-1 shadow"
          style={{ left: `${x}%`, background: s.c }}
          aria-hidden
        />
      </div>
      <div className="tabular mt-1 grid grid-cols-3 text-[11px] text-ink-3">
        <span style={{ paddingLeft: "calc(20% - 1.5rem)" }}>{fmtPrice(p.lower)}</span>
        <span className="text-center font-medium text-ink">
          Price {fmtPrice(p.price)} {p.tokenB.symbol}
        </span>
        <span className="text-right" style={{ paddingRight: "calc(20% - 1.5rem)" }}>
          {fmtPrice(p.upper)}
        </span>
      </div>
    </div>
  );
}
