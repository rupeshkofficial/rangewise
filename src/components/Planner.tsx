"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  fillHourlyGaps,
  rollingWindows,
  runBacktest,
  suggestRanges,
  verdictFor,
  type PoolModel,
  type Suggestion,
} from "@/lib/backtest";
import { pct, price as fmtPrice, usd } from "@/lib/format";
import { rangeGrid } from "@/lib/rangeGrid";
import { riskFlags } from "@/lib/risk";
import type { PoolBundle } from "@/lib/types";
import { LiquidityDepthChart, PriceRangeChart, RollingChart, ValueChart } from "./Charts";
import { Source } from "./Attribution";
import ComparePools from "./ComparePools";
import OpenPosition from "./OpenPosition";
import RangeFinder from "./RangeFinder";
import RiskPanel from "./RiskPanel";
import TokenPair from "./TokenPair";
import ShareBar from "./ShareBar";
import VerificationPanel from "./VerificationPanel";

const HOLD_OPTIONS = [3, 7, 14, 30];

export default function Planner() {
  const { address } = useParams<{ address: string }>();
  const search = useSearchParams();
  const router = useRouter();
  // Results are tagged with the address they belong to, so navigating to another pool
  // shows the loading state without resetting state inside an effect.
  const [loaded, setLoaded] = useState<{ address: string; bundle?: PoolBundle; error?: string } | null>(null);
  const bundle = loaded?.address === address ? (loaded.bundle ?? null) : null;
  const error = loaded?.address === address ? (loaded.error ?? null) : null;

  const [deposit, setDeposit] = useState(() => Number(search.get("usd")) || 1000);
  const [lowerPct, setLowerPct] = useState<number | null>(() => (search.get("lo") ? Number(search.get("lo")) : null));
  const [upperPct, setUpperPct] = useState<number | null>(() => (search.get("hi") ? Number(search.get("hi")) : null));
  const [holdChoice, setHoldDays] = useState(() => Number(search.get("days")) || 7);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/pool/${address}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load this pool");
        if (!cancelled) setLoaded({ address, bundle: j });
      })
      .catch((e) => !cancelled && setLoaded({ address, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [address]);

  const prepared = useMemo(() => {
    if (!bundle) return null;
    const { candles, gapHours } = fillHourlyGaps(bundle.candles);
    const model: PoolModel = {
      feeRate: bundle.chain.feeRate,
      protocolFeeRate: bundle.chain.protocolFeeRate,
      segments: bundle.segments,
      mapPrice: bundle.chain.price,
    };
    return { candles, gapHours, model, availableDays: Math.floor(candles.length / 24) };
  }, [bundle]);

  // One holding period drives everything: the latest window (tiles + charts), every past
  // window (bar chart + verdict) and the range sizing. Capped so at least 3 windows exist.
  const holdDays = prepared ? Math.max(1, Math.min(holdChoice, prepared.availableDays - 3)) : holdChoice;
  const effectiveWindow = holdDays;

  const suggestions: Array<Suggestion & { stats: ReturnType<typeof rollingWindows> }> = useMemo(() => {
    if (!prepared) return [];
    // Volatility from the last 30 days, scaled to the holding period.
    const recent = prepared.candles.slice(-30 * 24);
    return suggestRanges(recent, holdDays).map((s) => ({
      ...s,
      stats: rollingWindows(prepared.candles, prepared.model, { lowerPct: s.lowerPct, upperPct: s.upperPct, depositUsd: deposit }, holdDays),
    }));
  }, [prepared, holdDays, deposit]);

  // Default to the balanced suggestion until the user picks a range.
  const lo = lowerPct ?? suggestions[1]?.lowerPct ?? -10;
  const hi = upperPct ?? suggestions[1]?.upperPct ?? 10;
  const strategy = useMemo(() => ({ lowerPct: lo, upperPct: hi, depositUsd: deposit }), [lo, hi, deposit]);

  const result = useMemo(() => {
    if (!prepared) return null;
    const n = prepared.candles.length;
    return runBacktest(prepared.candles, prepared.model, strategy, Math.max(0, n - effectiveWindow * 24), n);
  }, [prepared, strategy, effectiveWindow]);

  // Range finder: a grid of ranges replayed across every past window (~20 ms).
  const grid = useMemo(
    () => (prepared ? rangeGrid(prepared.candles, prepared.model, deposit, holdDays) : null),
    [prepared, deposit, holdDays],
  );

  const rolling = useMemo(
    () => (prepared ? rollingWindows(prepared.candles, prepared.model, strategy, holdDays) : null),
    [prepared, strategy, holdDays],
  );

  // Keep the URL shareable.
  useEffect(() => {
    if (lowerPct == null || upperPct == null) return;
    const t = setTimeout(() => {
      router.replace(
        `/pool/${address}?usd=${deposit}&lo=${lowerPct.toFixed(2)}&hi=${upperPct.toFixed(2)}&days=${holdChoice}`,
        { scroll: false },
      );
    }, 400);
    return () => clearTimeout(t);
  }, [address, deposit, lowerPct, upperPct, holdChoice, router]);

  if (error)
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-critical">⚠ {error}</p>
        <p className="mt-2 text-sm text-ink-2">RangeWise supports Orca Whirlpool pools on Solana mainnet.</p>
        <Link href="/" className="mt-4 inline-block text-sm text-accent">← Pick another pool</Link>
      </div>
    );
  if (!bundle || !prepared) return <LoadingState />;

  const b = bundle;
  const pair = `${b.tokenA.symbol}/${b.tokenB.symbol}`;
  const nowPrice = b.chain.price;
  const verdict = verdictFor(rolling);
  const flags = riskFlags(b, result, rolling, prepared.gapHours);
  const lpFeePct = b.chain.feeRate * 100;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <TokenPair a={b.tokenA} b={b.tokenB} size={36} />
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em]">{pair}</h1>
            <p className="text-sm text-ink-2">
              Orca Whirlpool · {pct(lpFeePct, 2)} fee tier ·{" "}
              <a className="underline decoration-ink-3" href={`https://solscan.io/account/${b.address}`} target="_blank" rel="noreferrer">
                {b.address.slice(0, 4)}…{b.address.slice(-4)}
              </a>
            </p>
          </div>
        </div>
        <div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <HeaderStat k="Price now (on-chain)" v={`${fmtPrice(nowPrice)} ${b.tokenB.symbol}`} />
            <HeaderStat k="Liquidity" v={usd(b.tvlUsd, { compact: true })} />
            <HeaderStat k="24h volume" v={usd(b.volume24hUsd, { compact: true })} />
          </div>
          <Source what="Liquidity and volume by" extra="; price read from Solana" className="mt-1 sm:text-right" />
        </div>
      </div>

      <SectionNav />

      <div className="mt-3 grid gap-8 lg:grid-cols-[320px_1fr]">
        {/* Controls stay in view while the results scroll past. */}
        <aside className="space-y-4 lg:sticky lg:top-[150px] lg:max-h-[calc(100vh-162px)] lg:self-start lg:overflow-y-auto lg:pb-2 [scrollbar-width:thin]">
          <Card title="Your position">
            <label className="block text-xs text-ink-2" htmlFor="deposit">Deposit (USD)</label>
            <input
              id="deposit"
              type="number"
              min={10}
              step={100}
              value={deposit}
              onChange={(e) => setDeposit(Math.max(1, Number(e.target.value) || 0))}
              className="tabular mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
            />

            <div className="mt-3 grid grid-cols-2 gap-3">
              <PctInput label="Lower bound" value={lo} onChange={(v) => { setLowerPct(Math.min(v, -0.1)); setUpperPct(hi); }} min={-95} max={-0.1} />
              <PctInput label="Upper bound" value={hi} onChange={(v) => { setUpperPct(Math.max(v, 0.1)); setLowerPct(lo); }} min={0.1} max={500} />
            </div>
            <p className="tabular mt-2 text-xs text-ink-3">
              Opened now: {fmtPrice(nowPrice * (1 + lo / 100))} – {fmtPrice(nowPrice * (1 + hi / 100))} {b.tokenB.symbol} per {b.tokenA.symbol}
            </p>

            <div className="mt-3">
              <span className="text-xs text-ink-2">How long you&apos;d hold it</span>
              <Segmented options={HOLD_OPTIONS.filter((d) => d <= prepared.availableDays - 3)} value={holdDays} onChange={setHoldDays} suffix="d" />
            </div>
          </Card>

          <Card title="Suggested ranges" subtitle={`Sized to ${pair}'s real volatility over ${holdDays} days`}>
            <a href="#finder" className="-mt-1 mb-2 block text-xs text-accent hover:underline">
              Or let the range finder test 100 ranges ↓
            </a>
            <div className="space-y-2">
              {suggestions.map((s) => {
                const active = Math.abs(s.lowerPct - lo) < 0.01 && Math.abs(s.upperPct - hi) < 0.01;
                return (
                  <button
                    key={s.key}
                    onClick={() => { setLowerPct(s.lowerPct); setUpperPct(s.upperPct); }}
                    aria-pressed={active}
                    title={s.description}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${active ? "border-accent bg-accent/10" : "border-line hover:bg-surface-2"}`}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="font-medium">{s.label}</span>
                      <span className="tabular text-xs text-ink-2">{pct(s.lowerPct, 1)} / {pct(s.upperPct, 1, true)}</span>
                    </div>
                    {s.stats && (
                      <div className="tabular mt-1.5 grid grid-cols-3 gap-1 text-xs text-ink-2">
                        <span title="Share of past windows where this range beat holding">Beat hold <b className="font-medium text-ink">{pct(s.stats.beatHodlPct, 0)}</b></span>
                        <span title="Median fee APR">APR <b className="font-medium text-ink">{pct(s.stats.medianFeeAprPct, 0)}</b></span>
                        <span title="Median time in range">In range <b className="font-medium text-ink">{pct(s.stats.medianTimeInRangePct, 0)}</b></span>
                      </div>
                    )}
                    {active && <p className="mt-1 text-xs text-ink-3">{s.description}</p>}
                  </button>
                );
              })}
            </div>
          </Card>

          <a
            href="#open"
            className="flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:brightness-110"
          >
            Open this range on Orca <span aria-hidden>↓</span>
          </a>
        </aside>

        {/* Results, in reading order: answer → evidence → pool → action → proof */}
        <div className="min-w-0 space-y-12">
          <Section
            id="summary"
            title="Summary"
            hint={`${usd(deposit)} in ${pct(lo, 1)} / ${pct(hi, 1, true)}, held ${holdDays} days`}
            source={<Source what="Hourly prices, volume and token security data provided by" extra=". Liquidity and fee tier read from the Whirlpool on Solana." />}
          >
            <VerdictBanner verdict={verdict.verdict} headline={verdict.headline} />
            <ShareBar
              path={`/pool/${address}?usd=${deposit}&lo=${lo.toFixed(2)}&hi=${hi.toFixed(2)}&days=${holdChoice}`}
              text={
                rolling
                  ? `I replayed a ${pct(lo, 1)} / ${pct(hi, 1, true)} ${pair} range on Orca: providing liquidity beat just holding in ${rolling.beatHodlPct.toFixed(0)}% of the past ${rolling.windows} ${holdDays}-day windows. Check a range before you deposit:`
                  : `Replaying a ${pair} LP range on Orca before depositing:`
              }
            />
            {result && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Fees earned" value={usd(result.feesUsd)} sub={`${pct(result.feeAprPct, 0)} APR`} />
                <Stat label="Impermanent loss" value={usd(result.ilUsd, { sign: true })} sub={`${pct(result.ilPct, 2, true)} vs holding`} />
                <Stat
                  label="LP vs just holding"
                  value={usd(result.netVsHodlUsd, { sign: true })}
                  sub={result.netVsHodlUsd >= 0 ? "▲ fees beat the loss" : "▼ loss beat the fees"}
                  emphasis
                />
                <Stat label="Time in range" value={pct(result.timeInRangePct, 0)} sub={`longest gap ${(result.longestOutOfRangeHours / 24).toFixed(1)}d`} />
              </div>
            )}
            <p className="text-xs text-ink-3">Figures above replay the last {effectiveWindow} days. The charts below show how they happened.</p>
            <RiskPanel flags={flags} />
          </Section>

          {grid && (
            <Section id="finder" title="Range finder" hint={`${grid.lowers.length * grid.uppers.length} ranges × every past ${holdDays}-day window`}>
              <RangeFinder
                grid={grid}
                lowerPct={lo}
                upperPct={hi}
                onPick={(l, u) => {
                  setLowerPct(l);
                  setUpperPct(u);
                  document.getElementById("summary")?.scrollIntoView({ block: "start" });
                }}
              />
            </Section>
          )}

          {result && (
            <Section
              id="replay"
              title="Replay"
              hint={`Opened ${effectiveWindow} days ago at ${fmtPrice(result.entryPrice)} ${b.tokenB.symbol}`}
              source={<Source what="Hourly price and volume data provided by" />}
            >
              <Card
                title="Price against your range"
                subtitle={`${b.tokenB.symbol} per ${b.tokenA.symbol}, hourly. Shaded band: your range around the entry price.`}
              >
                <PriceRangeChart series={result.series} quoteSymbol={b.tokenB.symbol} />
              </Card>
              <Card
                title={`${usd(deposit)} deposited: LP vs holding`}
                subtitle={`Ends at ${usd(result.positionUsd + result.feesUsd)} as an LP vs ${usd(result.hodlUsd)} just holding the same tokens. P&L vs deposit: ${pct(result.pnlPct, 1, true)}.`}
              >
                <ValueChart series={result.series} />
              </Card>
            </Section>
          )}

          {rolling && (
            <Section id="history" title="Track record" hint="Was the last week just luck?" source={<Source what="Hourly price and volume data provided by" />}>
              <Card
                title={`Every ${holdDays}-day window in the data`}
                subtitle={`The same range opened on each of ${rolling.windows} past days and held ${holdDays} days. Beat holding in ${pct(rolling.beatHodlPct, 0)}; median ${pct(rolling.medianNetVsHodlPct, 2, true)}, worst ${pct(rolling.worstNetVsHodlPct, 2, true)}.`}
              >
                <RollingChart results={rolling.results} holdDays={holdDays} />
              </Card>
            </Section>
          )}

          <Section
            id="pool"
            title="Pool"
            hint="Who you share fees with"
            source={<Source what="Liquidity curve read from Solana. Pool list, liquidity and candles for the comparison provided by" />}
          >
            <Card
              title="Where the liquidity sits now"
              subtitle="Active liquidity read from every tick of this Whirlpool on Solana. Your share of fees depends on how much liquidity competes with you inside your range."
            >
              <LiquidityDepthChart
                segments={b.segments}
                current={nowPrice}
                lower={nowPrice * (1 + lo / 100)}
                upper={nowPrice * (1 + hi / 100)}
              />
            </Card>
            <ComparePools bundle={b} strategy={strategy} windowDays={effectiveWindow} holdDays={holdDays} />
          </Section>

          <Section id="open" title="Open" hint="One transaction from your wallet">
            <OpenPosition bundle={b} lowerPct={lo} upperPct={hi} depositUsd={deposit} />
          </Section>

          <Section id="checks" title="Checks" hint="Are the numbers right?">
            <VerificationPanel bundle={b} gapHours={prepared.gapHours} result={result} />
          </Section>
        </div>
      </div>
    </div>
  );
}

const SECTIONS = [
  { id: "summary", label: "Summary" },
  { id: "finder", label: "Range finder" },
  { id: "replay", label: "Replay" },
  { id: "history", label: "Track record" },
  { id: "pool", label: "Pool" },
  { id: "open", label: "Open" },
  { id: "checks", label: "Checks" },
];

/** Sticky in-page navigation that highlights the section being read. */
function SectionNav() {
  const [active, setActive] = useState("summary");
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-165px 0px -60% 0px" },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);
  return (
    // The frosted strip behind the menu hides content scrolling underneath, edge to edge.
    <div className="sticky top-[74px] z-20 -mx-4 mt-5 bg-bg/95 px-4 pb-3 pt-1 backdrop-blur-md supports-[backdrop-filter]:bg-bg/90">
    <nav aria-label="Planner sections" className="rounded-xl border border-line bg-surface-1 px-2 shadow-sm">
      <ul className="flex gap-1 overflow-x-auto py-2 text-sm [scrollbar-width:none]">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? "true" : undefined}
              className={`block whitespace-nowrap rounded-lg px-3 py-1.5 transition ${
                active === s.id ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"
              }`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
    </div>
  );
}

function Section({
  id,
  title,
  hint,
  source,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  source?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-40 space-y-4" aria-labelledby={`${id}-h`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
        <h2 id={`${id}-h`} className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span className="h-4 w-1 rounded-full bg-accent" aria-hidden />
          {title}
        </h2>
        {hint && <span className="tabular text-xs text-ink-3">{hint}</span>}
      </div>
      {children}
      {source}
    </section>
  );
}

function LoadingState() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="h-8 w-48 animate-pulse rounded bg-surface-2" />
      <p className="mt-4 text-sm text-ink-2">
        Reading the pool from Solana and loading 1,000 hours of CoinGecko candles…
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="h-96 animate-pulse rounded-2xl bg-surface-1" />
        <div className="h-96 animate-pulse rounded-2xl bg-surface-1" />
      </div>
    </div>
  );
}

export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <h3 className="font-medium">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

function HeaderStat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="eyebrow !text-[10px]">{k}</div>
      <div className="tabular mt-0.5 font-medium">{v}</div>
    </div>
  );
}

function Stat({ label, value, sub, emphasis }: { label: string; value: string; sub?: string; emphasis?: boolean }) {
  return (
    <div className={`card p-4 ${emphasis ? "!border-accent/60 shadow-[0_0_0_1px_rgba(37,99,235,0.12),0_10px_30px_-12px_rgba(37,99,235,0.35)]" : ""}`}>
      <div className="text-xs text-ink-2">{label}</div>
      <div className="tabular mt-1 text-xl font-semibold">{value}</div>
      {sub && <div className="tabular mt-0.5 text-xs text-ink-3">{sub}</div>}
    </div>
  );
}

function VerdictBanner({ verdict, headline }: { verdict: "good" | "caution" | "high"; headline: string }) {
  const cfg = {
    good: { icon: "✓", label: "Looks reasonable", color: "var(--good)" },
    caution: { icon: "!", label: "Use caution", color: "var(--warning)" },
    high: { icon: "✕", label: "High risk", color: "var(--critical)" },
  }[verdict];
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-line p-4"
      style={{
        borderLeft: `4px solid ${cfg.color}`,
        background: `linear-gradient(90deg, color-mix(in oklab, ${cfg.color} 14%, transparent), transparent 60%), var(--surface-1)`,
      }}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-bg" style={{ background: cfg.color }} aria-hidden>
        {cfg.icon}
      </span>
      <div>
        <div className="font-semibold">{cfg.label}</div>
        <div className="text-sm text-ink-2">{headline}</div>
      </div>
    </div>
  );
}

function PctInput({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <label className="block">
      <span className="text-xs text-ink-2">{label}</span>
      <div className="mt-1 flex items-center rounded-lg border border-line bg-bg focus-within:border-accent">
        <input
          type="number"
          step={0.5}
          min={min}
          max={max}
          value={Number(value.toFixed(2))}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
          className="tabular w-full bg-transparent px-3 py-2 outline-none"
        />
        <span className="pr-3 text-sm text-ink-3">%</span>
      </div>
      <input
        type="range"
        min={min}
        max={Math.min(max, 100)}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full"
        aria-label={`${label} slider`}
      />
    </label>
  );
}

function Segmented({ options, value, onChange, suffix }: { options: number[]; value: number; onChange: (v: number) => void; suffix: string }) {
  return (
    <div className="mt-1 flex rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`flex-1 rounded-md py-1.5 text-sm ${o === value ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
        >
          {o}
          {suffix}
        </button>
      ))}
    </div>
  );
}
