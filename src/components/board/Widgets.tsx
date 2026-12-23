"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { BoardRow } from "@/lib/board";
import { usd } from "@/lib/format";
import { CoinGeckoLink } from "../Attribution";
import TokenPair from "../TokenPair";
import { beatTone, useBoard } from "./useBoard";

export function Sparkline({ data, width = 96, height = 28, color = "#9aa3b2" }: { data: number[]; width?: number; height?: number; color?: string }) {
  if (data.length < 2) return null;
  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const span = hi - lo || 1;
  const d = data
    .map((v, i) => `${i ? "L" : "M"}${((i / (data.length - 1)) * width).toFixed(1)},${(2 + (1 - (v - lo) / span) * (height - 4)).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function BeatChip({ pct }: { pct: number }) {
  const c = beatTone(pct);
  return (
    <span
      className="tabular inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: c, background: `color-mix(in oklab, ${c} 14%, transparent)` }}
    >
      {pct >= 60 ? "▲" : pct >= 50 ? "●" : "▼"} {pct.toFixed(0)}%
    </span>
  );
}

const planHref = (r: BoardRow) =>
  r.best ? `/pool/${r.address}?usd=1000&lo=${r.best.lowerPct.toFixed(2)}&hi=${r.best.upperPct.toFixed(2)}&days=7` : `/pool/${r.address}`;

/** Scrolling strip of every scanned pool and how often its best range beat holding. */
export function Ticker() {
  const { board } = useBoard();
  const rows = board?.rows.filter((r) => r.best && !r.stable) ?? [];
  if (!rows.length) return <div className="h-11" aria-hidden />;
  const items = [...rows, ...rows];
  return (
    <div className="ticker group relative overflow-hidden border-y border-line/70 bg-surface-1/40 py-2.5" aria-label="Pools scanned today">
      <div className="ticker-track flex w-max gap-3 pr-3 group-hover:[animation-play-state:paused]">
        {items.map((r, i) => (
          <Link
            key={`${r.address}-${i}`}
            href={planHref(r)}
            aria-hidden={i >= rows.length}
            tabIndex={i >= rows.length ? -1 : undefined}
            className="flex items-center gap-2 rounded-full border border-line bg-surface-1 px-3 py-1 text-xs transition hover:border-accent/60"
          >
            <TokenPair a={r.tokenA} b={r.tokenB} size={16} />
            <span className="font-medium">{r.pair}</span>
            <BeatChip pct={r.best!.beatHodlPct} />
          </Link>
        ))}
      </div>
    </div>
  );
}

function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString("en-US") }: { value: number; format?: (n: number) => string }) {
  const [v, setV] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const r = requestAnimationFrame(() => setV(value));
      return () => cancelAnimationFrame(r);
    }
    let raf = 0;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      obs.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 1400);
        setV(value * (1 - Math.pow(1 - k, 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    obs.observe(el);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);
  return (
    <span ref={ref} className="tabular">
      {format(v)}
    </span>
  );
}

/** The scale of today's scan, counted up as it scrolls into view. */
export function BoardStats() {
  const { board } = useBoard();
  const s = board?.stats;
  const items = [
    { k: "Orca pools scanned today", v: s?.pools },
    { k: "ranges tested", v: s?.rangesTested },
    { k: "past weeks replayed", v: s?.windowsReplayed },
    { k: "LP positions verified on Solana", v: s?.positionsVerified },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
      {items.map((it) => (
        <div key={it.k} className="bg-surface-1 px-5 py-5">
          <div className="text-3xl font-semibold tracking-[-0.03em]">
            {it.v == null ? <span className="inline-block h-8 w-20 animate-pulse rounded bg-surface-2" /> : <CountUp value={it.v} />}
          </div>
          <div className="mt-1 text-xs text-ink-3">{it.k}</div>
        </div>
      ))}
    </div>
  );
}

function Row({ r }: { r: BoardRow }) {
  return (
    <Link href={planHref(r)} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
      <TokenPair a={r.tokenA} b={r.tokenB} size={24} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{r.pair}</div>
        <div className="tabular truncate text-[11px] text-ink-3">
          {r.best ? `${r.best.lowerPct.toFixed(1)}% / +${r.best.upperPct.toFixed(1)}%` : "–"} · {usd(r.volume24hUsd, { compact: true })} vol
        </div>
      </div>
      <Sparkline data={r.spark} width={72} height={24} />
      {r.best && <BeatChip pct={r.best.beatHodlPct} />}
    </Link>
  );
}

/** Where providing liquidity held up across past weeks, and where holding won. */
export function BoardHighlights() {
  const { board, error } = useBoard();
  if (error) return <p className="text-sm text-ink-2">The board is updating. Try again in a minute, or pick a pool below.</p>;
  const movers = board?.rows.filter((r) => !r.stable && r.best) ?? [];
  const working = movers.slice(0, 5);
  const hold = [...movers].reverse().filter((r) => r.best!.beatHodlPct < 55).slice(0, 5);
  const traps = movers.filter((r) => r.aprTrap);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        title="LPing is working"
        hint="Best range beat holding in most past weeks"
        tone="var(--good)"
        rows={board ? working : null}
      />
      <Panel
        title="Just hold"
        hint="Even the best range lost to holding too often"
        tone="var(--critical)"
        rows={board ? hold : null}
        empty="No pool in today's scan is a clear hold. Good week for LPs."
      />
      {traps.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm lg:col-span-2">
          <span className="font-medium text-warning">⚠ APR traps this week:</span>
          {traps.map((r) => (
            <Link key={r.address} href={`/pool/${r.address}`} className="rounded-full border border-line bg-surface-1 px-2.5 py-0.5 text-xs hover:border-warning/60">
              {r.pair} · {r.lastWeek.feeAprPct.toFixed(0)}% APR, {usd(r.lastWeek.netVsHodlUsd)} vs holding
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Panel({ title, hint, tone, rows, empty }: { title: string; hint: string; tone: string; rows: BoardRow[] | null; empty?: string }) {
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: tone }} aria-hidden />
          <h3 className="font-semibold">{title}</h3>
        </div>
        <span className="text-[11px] text-ink-3">{hint}</span>
      </div>
      <div className="divide-y divide-line">
        {rows == null
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="px-4 py-3.5">
                <div className="h-4 w-2/3 animate-pulse rounded bg-surface-2" />
              </div>
            ))
          : rows.length
            ? rows.map((r) => <Row key={r.address} r={r} />)
            : <p className="px-4 py-6 text-sm text-ink-2">{empty}</p>}
      </div>
    </div>
  );
}

export function BoardSource({ className = "" }: { className?: string }) {
  const { board } = useBoard();
  return (
    <p className={`text-xs text-ink-3 ${className}`}>
      Hourly prices and volume by <CoinGeckoLink />; liquidity and positions read from Solana.
      {board && ` Scanned ${new Date(board.scannedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`}
      {" "}$1,000 deposit, 7-day hold, every past week. Simulations, not financial advice.
    </p>
  );
}
