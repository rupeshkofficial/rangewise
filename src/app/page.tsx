import Link from "next/link";
import { BoardWidget, FinderWidget, HeroStack, HoldWidget, LiveStat } from "@/components/board/Landing";
import { BoardSource, BoardStats, Ticker } from "@/components/board/Widgets";
import PoolPicker from "@/components/PoolPicker";

const WHIRLPOOL_PROGRAM = "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc";
const DEVNET_TX =
  "https://solscan.io/tx/5Zx8riPdcNge6a7dVLHwUW2daxdeRiCjRhJjm6xKMQ1WVQjzT48zUFSkfSwmsPhBNNkjvy9hpvQnDgXWkFpRQ4YV?cluster=devnet";

export default function Home() {
  return (
    <>
      {/* Hero */}
      <div className="mx-auto max-w-6xl px-4">
        <section className="grid items-center gap-16 pb-24 pt-16 md:pt-24 lg:grid-cols-[1fr_minmax(0,540px)] lg:gap-10">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-1 px-3 py-1 font-mono text-[11px] text-ink-2 shadow-sm">
              <span className="live-dot" aria-hidden />
              orca whirlpools · replayed on live coingecko data
            </p>
            <h1 className="mt-6 text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.045em] text-balance md:text-[4.4rem]">
              Will your LP range{" "}
              <span className="relative inline-block whitespace-nowrap">
                beat holding?
                <svg viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full text-accent" aria-hidden>
                  <path d="M2 9 C 60 2, 120 13, 180 6 S 270 4, 298 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-pretty text-ink-2">
              A 100% APR can still lose you money. RangeWise replays any range on real market data against the pool&apos;s on-chain liquidity,
              across every past week, and tells you which range wins, or when to just hold.
            </p>
            <div className="relative mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/board"
                className="rounded-xl bg-ink px-5 py-3 text-sm font-medium text-white shadow-[0_10px_30px_-10px_rgba(12,14,19,0.6)] transition hover:opacity-90"
              >
                Open the Range Board →
              </Link>
              <Link href="/positions" className="rounded-xl border border-line bg-surface-1 px-5 py-3 text-sm font-medium shadow-sm transition hover:bg-surface-2">
                Check my positions
              </Link>
              <span className="font-hand pointer-events-none absolute -top-9 left-[300px] hidden rotate-[-4deg] text-xl text-accent sm:block" aria-hidden>
                free, no wallet needed ↙
              </span>
            </div>
            <p className="mt-7 text-xs text-ink-3">
              Live data from <b className="font-medium text-ink-2">CoinGecko</b>, <b className="font-medium text-ink-2">Orca</b> and{" "}
              <b className="font-medium text-ink-2">Solana</b>, rescanned every 30 minutes.
            </p>
          </div>
          <HeroStack />
        </section>
      </div>

      <Ticker />

      <div className="mx-auto max-w-6xl px-4">
        <section className="pt-16">
          <BoardStats />
        </section>

        {/* Features, each with a live widget */}
        <section id="how" className="scroll-mt-24 space-y-6 pt-16">
          <Feature
            n="01"
            tag="Range Board"
            title="Every top pool, scored against holding."
            text="Every 30 minutes RangeWise replays 100 ranges on each top Orca pool across every past week, and ranks where providing liquidity actually beat just holding your tokens."
            stats={
              <>
                <LiveStat k="pools scanned" pick="pools" />
                <LiveStat k="ranges tested" pick="ranges" />
                <LiveStat k="past weeks replayed" pick="weeks" />
              </>
            }
            link={{ href: "/board", label: "Open the Range Board" }}
          >
            <BoardWidget />
          </Feature>

          <Feature
            n="02"
            tag="Range finder"
            title="100 ranges. One that holds up."
            text="Tight to wide, skewed up or down, sized to each pool's real volatility. The star goes to the range whose neighbours also did well, so one lucky result can't win."
            stats={
              <>
                <Fact v="10×10" k="ranges per pool" />
                <Fact v="35" k="past weeks each" />
                <Fact v="1 click" k="to load it" />
              </>
            }
            link={{ href: "#pools", label: "Find a range for any pool" }}
          >
            <FinderWidget />
          </Feature>

          <Feature
            n="03"
            tag="Risk"
            title="High APR, still behind holding."
            text="RangeWise flags APR traps, where fees looked great but price moves cost more, and says plainly when even the best range loses to holding too often."
            stats={
              <>
                <Fact v="✓ ! ✕" k="plain verdicts" />
                <Fact v="7d" k="last week replay" />
                <Fact v="every wk" k="track record" />
              </>
            }
            link={{ href: "/board", label: "See this week's traps" }}
          >
            <HoldWidget />
          </Feature>

          <Feature
            n="04"
            tag="Verify"
            title="Numbers you can check yourself."
            text="Every pool page rebuilds the liquidity curve from Solana and checks it against the sum of every open LP position, and cross-checks CoinGecko's price against the chain."
            stats={
              <>
                <LiveStat k="positions verified" pick="positions" />
                <Fact v="0.000%" k="difference" />
                <Fact v="open" k="source" />
              </>
            }
            link={{ href: "/methodology", label: "Read the methodology" }}
          >
            <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line text-sm">
              {[
                ["Liquidity", "Rebuilt from tick arrays, matched to every position"],
                ["Price", "CoinGecko close vs Whirlpool sqrtPrice"],
                [
                  "Program",
                  <a key="p" href={`https://solscan.io/account/${WHIRLPOOL_PROGRAM}`} target="_blank" rel="noreferrer" className="font-mono text-xs hover:text-ink">
                    {WHIRLPOOL_PROGRAM.slice(0, 8)}…{WHIRLPOOL_PROGRAM.slice(-6)} ↗
                  </a>,
                ],
                [
                  "Real tx",
                  <a key="t" href={DEVNET_TX} target="_blank" rel="noreferrer" className="hover:text-ink">
                    Position opened through RangeWise ↗
                  </a>,
                ],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="flex items-center gap-2 font-medium">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-good text-[11px] text-white" aria-hidden>
                      ✓
                    </span>
                    {k}
                  </dt>
                  <dd className="text-right text-ink-2">{v}</dd>
                </div>
              ))}
            </dl>
          </Feature>

          <Feature
            n="05"
            tag="Open & track"
            title="Open it in one transaction. Then keep an eye on it."
            text="Happy with the plan? Open the exact range on Orca from your own wallet, built with Orca's official SDK. Then My positions shows whether each position is still earning."
            stats={
              <>
                <Fact v="1 tx" k="to open" />
                <Fact v="0 keys" k="on our server" />
                <Fact v="devnet" k="free test mode" />
              </>
            }
            link={{ href: "/positions", label: "Check my positions" }}
          >
            <div className="space-y-3">
              {[
                { pair: "SOL/USDC", s: "In range, earning fees", c: "var(--good)", x: 46 },
                { pair: "SOL/WETH", s: "Near the edge of its range", c: "var(--warning)", x: 77 },
                { pair: "JLP/USDC", s: "Out of range, earning nothing", c: "var(--critical)", x: 92 },
              ].map((p) => (
                <div key={p.pair} className="rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{p.pair}</span>
                    <span className="text-xs font-medium" style={{ color: p.c }}>
                      ● {p.s}
                    </span>
                  </div>
                  <div className="relative mt-3 h-1.5 rounded-full bg-surface-2">
                    <div className="absolute inset-y-0 left-[15%] right-[15%] rounded-full bg-accent/60" />
                    <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${p.x}%`, background: p.c }} />
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-ink-3">Example layout. Connect a wallet on My positions to see your own.</p>
            </div>
          </Feature>
          <BoardSource />
        </section>

        <section id="pools" className="scroll-mt-24 pt-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow !text-accent">Plan a range</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">Any Orca pool, your range, your deposit.</h2>
            </div>
            <p className="font-hand rotate-[-2deg] text-xl text-accent">search a token or paste a pool ↓</p>
          </div>
          <PoolPicker />
        </section>
      </div>
    </>
  );
}

function Feature({
  n,
  tag,
  title,
  text,
  stats,
  link,
  children,
}: {
  n: string;
  tag: string;
  title: string;
  text: string;
  stats: React.ReactNode;
  link: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="card grid gap-10 p-6 md:p-10 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="flex flex-col">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">
          <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-ink-2">{n}</span>
          {tag}
        </p>
        <h3 className="mt-5 text-3xl font-semibold leading-[1.08] tracking-[-0.035em] text-balance md:text-[2.4rem]">{title}</h3>
        <p className="mt-4 max-w-md leading-relaxed text-ink-2">{text}</p>
        <div className="mt-8 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-5">{stats}</div>
        <Link href={link.href} className="mt-6 text-sm font-medium hover:text-accent lg:mt-auto lg:pt-6">
          {link.label} →
        </Link>
      </div>
      <div className="min-w-0 self-center">{children}</div>
    </div>
  );
}

function Fact({ v, k }: { v: string; k: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tracking-tight">{v}</div>
      <div className="text-[11px] text-ink-3">{k}</div>
    </div>
  );
}
