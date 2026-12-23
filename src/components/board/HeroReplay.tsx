"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { price as fmtPrice, usd } from "@/lib/format";
import TokenPair from "../TokenPair";
import { useBoard } from "./useBoard";

const W = 560;
const H = 220;
const PAD = { l: 8, r: 64, t: 14, b: 14 };
const PLAY_MS = 7000;
const HOLD_MS = 3500;

/** Replays the range finder's pick for a live pool over the last 7 days, on a loop. */
export default function HeroReplay() {
  const { board, error } = useBoard();
  const hero = board?.hero ?? null;
  const row = useMemo(() => board?.rows.find((r) => r.address === hero?.address) ?? null, [board, hero]);
  const n = hero?.points.length ?? 0;
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (!n) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const r = requestAnimationFrame(() => setIdx(n - 1));
      return () => cancelAnimationFrame(r);
    }
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      // rAF timestamps can be slightly earlier than performance.now(): never go below zero.
      const el = Math.max(0, now - start);
      if (el > PLAY_MS + HOLD_MS) start = now;
      setIdx(Math.min(n - 1, Math.floor((Math.min(el, PLAY_MS) / PLAY_MS) * (n - 1))));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n]);

  const geo = useMemo(() => {
    if (!hero) return null;
    const ps = hero.points.map((p) => p.price);
    let lo = Math.min(...ps, hero.lower);
    let hi = Math.max(...ps, hero.upper);
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
    const x = (i: number) => PAD.l + (i / Math.max(1, hero.points.length - 1)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    return { x, y };
  }, [hero]);

  if (error)
    return (
      <Shell>
        <p className="p-6 text-sm text-ink-2">Live replay is warming up. Pick a pool below to run your own.</p>
      </Shell>
    );
  if (!hero || !geo) return <Skeleton />;

  const at = Math.min(Math.max(0, idx), n - 1);
  const p = hero.points[at];
  const path = hero.points
    .slice(0, at + 1)
    .map((q, i) => `${i ? "L" : "M"}${geo.x(i).toFixed(1)},${geo.y(q.price).toFixed(1)}`)
    .join(" ");
  const area = `${path} L${geo.x(at).toFixed(1)},${H - PAD.b} L${geo.x(0).toFixed(1)},${H - PAD.b} Z`;
  const yU = geo.y(hero.upper);
  const yL = geo.y(hero.lower);
  const done = at >= n - 1;
  const day = Math.min(7, Math.floor((at / (n - 1)) * 7) + 1);

  return (
    <Shell>
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          {row && <TokenPair a={row.tokenA} b={row.tokenB} size={22} />}
          <div>
            <div className="text-sm font-semibold">{hero.pair}</div>
            <div className="text-[11px] text-ink-3">Orca Whirlpool · range finder pick</div>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink-2">
          <span className="live-dot" aria-hidden />
          {done ? "Replayed last 7 days" : `Replaying day ${day} of 7`}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-px bg-line/60">
        <Metric label="Fees earned" value={usd(p.feesUsd)} sub={`on $1,000 deposit`} />
        <Metric
          label="vs just holding"
          value={(p.netVsHodlUsd >= 0 ? "+" : "−") + usd(Math.abs(p.netVsHodlUsd))}
          tone={p.netVsHodlUsd >= 0 ? "var(--good)" : "var(--critical)"}
          sub={p.netVsHodlUsd >= 0 ? "▲ fees beat the loss" : "▼ loss beat the fees"}
        />
        <Metric
          label="Price"
          value={`${fmtPrice(p.price)} ${hero.quote}`}
          sub={p.inRange ? "● in range, earning" : "○ out of range"}
          tone={p.inRange ? undefined : "var(--warning)"}
        />
      </div>

      <div className="relative px-3 pt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${hero.pair} price over the last 7 days against the chosen range`}>
          <defs>
            <linearGradient id="hr-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2563eb" stopOpacity="0.16" />
              <stop offset="0.7" stopColor="#2563eb" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x={PAD.l} y={yU} width={W - PAD.l - PAD.r} height={yL - yU} fill="#2563eb" opacity="0.14" rx="4" />
          <line x1={PAD.l} x2={W - PAD.r} y1={yU} y2={yU} stroke="#2563eb" strokeOpacity="0.6" strokeDasharray="4 4" />
          <line x1={PAD.l} x2={W - PAD.r} y1={yL} y2={yL} stroke="#2563eb" strokeOpacity="0.6" strokeDasharray="4 4" />
          <text x={W - PAD.r + 6} y={yU + 4} className="fill-ink-2 text-[11px]">{`+${hero.upperPct.toFixed(1)}%`}</text>
          <text x={W - PAD.r + 6} y={yL + 4} className="fill-ink-2 text-[11px]">{`${hero.lowerPct.toFixed(1)}%`}</text>
          <path d={area} fill="url(#hr-area)" />
          <path d={path} fill="none" stroke="#0c0e13" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={geo.x(at)} cy={geo.y(p.price)} r="9" fill={p.inRange ? "#15803d" : "#b45309"} opacity="0.2" />
          <circle cx={geo.x(at)} cy={geo.y(p.price)} r="4" fill={p.inRange ? "#15803d" : "#b45309"} stroke="#fff" strokeWidth="2" />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 px-5 py-3.5">
        <p className="text-xs text-ink-2">
          This range beat holding in{" "}
          <b className="text-ink">{hero.beatHodlPct.toFixed(0)}%</b> of {hero.windows} past weeks
        </p>
        <Link
          href={`/pool/${hero.address}?usd=1000&lo=${hero.lowerPct.toFixed(2)}&hi=${hero.upperPct.toFixed(2)}&days=7`}
          className="text-xs font-medium text-accent hover:underline"
        >
          Open this plan →
        </Link>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-[radial-gradient(closest-side,rgba(37,99,235,0.16),transparent)] blur-2xl" aria-hidden />
      <div className="card overflow-hidden shadow-[0_30px_70px_-30px_rgba(12,14,19,0.28)]">{children}</div>
    </div>
  );
}

function Metric({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="bg-surface-1 px-4 py-3">
      <div className="text-[11px] text-ink-3">{label}</div>
      <div className="tabular mt-0.5 text-lg font-semibold" style={tone ? { color: tone } : undefined}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-ink-3">{sub}</div>
    </div>
  );
}

function Skeleton() {
  return (
    <Shell>
      <div className="space-y-4 p-5">
        <div className="h-5 w-40 animate-pulse rounded bg-surface-2" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-surface-2" />
          ))}
        </div>
        <div className="h-48 animate-pulse rounded-lg bg-surface-2" />
        <p className="text-xs text-ink-3">Replaying the top Orca pools on live CoinGecko data…</p>
      </div>
    </Shell>
  );
}
