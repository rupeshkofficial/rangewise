import Link from "next/link";
import HeroReplay from "@/components/board/HeroReplay";
import { BoardHighlights, BoardSource, BoardStats, Ticker } from "@/components/board/Widgets";
import PoolPicker from "@/components/PoolPicker";

const WHIRLPOOL_PROGRAM = "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc";
const DEVNET_TX =
  "https://solscan.io/tx/5Zx8riPdcNge6a7dVLHwUW2daxdeRiCjRhJjm6xKMQ1WVQjzT48zUFSkfSwmsPhBNNkjvy9hpvQnDgXWkFpRQ4YV?cluster=devnet";

const STEPS = [
  {
    k: "Replay",
    t: "30 days of real trading, hour by hour",
    d: "Hourly candles and volume from CoinGecko. Your fee share comes from the pool's actual on-chain liquidity, not a guess.",
  },
  {
    k: "Stress test",
    t: "The same range across every past week",
    d: "One lucky week proves nothing. RangeWise reruns your range over rolling windows and counts how often it beat simply holding.",
  },
  {
    k: "Range finder",
    t: "100 ranges scored in a heatmap",
    d: "Tight to wide, skewed up or down. It picks the range that wins most consistently, and tells you plainly when holding wins instead.",
  },
  {
    k: "Risk",
    t: "APR traps, thin pools, risky tokens",
    d: "A plain verdict with the reason. Flags for fee spikes, low liquidity and token risk, each with an icon and a label.",
  },
  {
    k: "Open",
    t: "One transaction from your wallet",
    d: "Happy with the plan? Open the exact range on Orca, or try it first on devnet with a test pool.",
  },
];

const VERIFY = [
  {
    k: "Liquidity",
    v: "Pool liquidity equals the sum of every LP position, checked live on each pool page",
  },
  {
    k: "Program",
    v: (
      <a href={`https://solscan.io/account/${WHIRLPOOL_PROGRAM}`} target="_blank" rel="noreferrer" className="font-mono text-[13px] hover:text-ink">
        {WHIRLPOOL_PROGRAM.slice(0, 8)}…{WHIRLPOOL_PROGRAM.slice(-6)} ↗
      </a>
    ),
  },
  {
    k: "Real tx",
    v: (
      <a href={DEVNET_TX} target="_blank" rel="noreferrer" className="hover:text-ink">
        A position opened through RangeWise on devnet ↗
      </a>
    ),
  },
  {
    k: "Method",
    v: (
      <Link href="/methodology" className="hover:text-ink">
        Every formula and assumption, written down →
      </Link>
    ),
  },
  {
    k: "Source",
    v: (
      <a href="https://github.com/rupeshkofficial/rangewise" target="_blank" rel="noreferrer" className="hover:text-ink">
        Open source on GitHub ↗
      </a>
    ),
  },
];

export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-6xl px-4">
        <section className="grid items-center gap-12 pb-14 pt-14 md:pt-20 lg:grid-cols-[1fr_minmax(0,540px)]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-1/70 px-3 py-1 text-xs text-ink-2 backdrop-blur">
              <span className="live-dot" aria-hidden />
              Live on Orca Whirlpools · CoinGecko data · Solana
            </p>
            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em] text-balance md:text-[3.6rem] md:leading-[1.02]">
              Will your LP range{" "}
              <span className="bg-gradient-to-r from-[#7db8ff] to-accent bg-clip-text text-transparent">beat holding?</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-ink-2">
              High APR doesn&apos;t mean you made money. RangeWise replays every range on real market data and the pool&apos;s on-chain
              liquidity, tests it across every past week, and tells you which range wins, or when to just hold.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/board"
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-[0_8px_30px_-8px_rgba(51,140,237,0.7)] transition hover:brightness-110"
              >
                See today&apos;s Range Board
              </Link>
              <a href="#pools" className="text-sm text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
                Plan any pool →
              </a>
            </div>
            <p className="mt-6 text-xs text-ink-3">Free, no wallet needed to plan. Open the position from your wallet when you&apos;re ready.</p>
          </div>
          <HeroReplay />
        </section>
      </div>

      <Ticker />

      <div className="mx-auto max-w-6xl px-4">
        <section className="pt-14">
          <BoardStats />
        </section>

        <section id="board" className="scroll-mt-20 pt-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow !text-accent">Today&apos;s Range Board</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Where LPing works, and where to just hold</h2>
            </div>
            <Link href="/board" className="text-sm text-accent hover:underline">
              See all pools →
            </Link>
          </div>
          <BoardHighlights />
          <BoardSource className="mt-3" />
        </section>

        <section id="pools" className="scroll-mt-20 pt-16">
          <p className="eyebrow !text-accent">Plan a range</p>
          <h2 className="mb-6 mt-3 text-3xl font-semibold tracking-[-0.03em]">Any Orca pool, your range, your deposit</h2>
          <PoolPicker />
        </section>

        <section id="how" className="grid scroll-mt-20 gap-10 py-20 md:grid-cols-[220px_1fr]">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">From pool to plan in a minute</h2>
          </div>
          <dl className="divide-y divide-line border-y border-line">
            {STEPS.map((s) => (
              <div key={s.k} className="grid gap-1 py-5 sm:grid-cols-[150px_1fr] sm:gap-6">
                <dt className="eyebrow pt-1 !text-accent">{s.k}</dt>
                <dd>
                  <p className="font-medium">{s.t}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{s.d}</p>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="grid gap-10 pb-20 md:grid-cols-[220px_1fr]">
          <div>
            <p className="eyebrow">Verify it yourself</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Numbers you can check</h2>
          </div>
          <dl className="divide-y divide-line border-y border-line">
            {VERIFY.map((r) => (
              <div key={r.k} className="grid gap-1 py-4 sm:grid-cols-[150px_1fr] sm:gap-6">
                <dt className="eyebrow pt-0.5">{r.k}</dt>
                <dd className="text-sm text-ink-2">{r.v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
