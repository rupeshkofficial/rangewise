import PoolPicker from "@/components/PoolPicker";

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="py-14 md:py-20">
        <p className="mb-3 text-sm font-medium text-accent">LP range planner for Orca Whirlpools on Solana</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">
          Know what a range would have earned and lost <span className="text-ink-2">before you deposit.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink-2">
          RangeWise replays real hourly CoinGecko pool data against the liquidity it reads from Solana, then shows your
          fees, impermanent loss, time out of range and how often the range beat simply holding.
        </p>
      </section>

      <PoolPicker />

      <section id="how" className="grid gap-4 py-16 md:grid-cols-3">
        {[
          {
            n: "1",
            t: "Pick a pool and a range",
            d: "Any Orca Whirlpool. Set a deposit and a price range, or start from a suggested tight, balanced or wide range sized to the pool's real volatility.",
          },
          {
            n: "2",
            t: "Replay it on real data",
            d: "Hourly candles and volume from CoinGecko, your share of fees from the pool's actual on-chain liquidity, then the same range tested across every past week.",
          },
          {
            n: "3",
            t: "See the risk, then open it",
            d: "A plain verdict and risk flags (APR traps, thin pools, risky tokens). Happy with it? Open the position on Orca from your wallet in one transaction.",
          },
        ].map((s) => (
          <div key={s.n} className="rounded-2xl border border-line bg-surface-1 p-5">
            <div className="mb-3 flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-sm text-ink-2">{s.n}</div>
            <h3 className="font-medium">{s.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{s.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
