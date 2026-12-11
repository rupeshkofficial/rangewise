import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Methodology · RangeWise" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-8">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">{children}</code>;
}

export default function Methodology() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <p className="text-sm font-medium text-accent">Methodology</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">How RangeWise gets its numbers</h1>
      <p className="mt-4 text-lg text-ink-2">
        Every figure comes from CoinGecko market data or straight from the Solana pool account. Where we have to assume something, we say
        so on the page.
      </p>

      <Section title="1. Data sources">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <b className="text-ink">CoinGecko on-chain API</b>: 1,000 hourly OHLCV candles per pool (about 41 days), priced in the pool&apos;s own
            orientation (<Code>currency=token&amp;token=&lt;mintA&gt;</Code>), joined hour by hour with the USD series for volume and USD
            prices. Also the pool list and search, pool liquidity and 24h volume, every pool for the same token pair across Solana DEXes,
            and token security data (trust score, holder concentration, mint and freeze authority, honeypot flag).
          </li>
          <li>
            <b className="text-ink">Solana mainnet</b>: the Whirlpool account (fee rate, protocol fee, tick spacing, current sqrtPrice, active
            liquidity, token vaults), every tick array the pool owns in both the fixed and dynamic layouts, and the vault balances.
          </li>
        </ul>
      </Section>

      <Section title="2. Rebuilding the liquidity curve from the chain">
        <p>
          Starting from the pool&apos;s current active liquidity, we walk every initialized tick outward. Crossing a tick upward adds its{" "}
          <Code>liquidityNet</Code>; crossing downward subtracts it. The result is the active liquidity at every price.
        </p>
        <p>
          <b className="text-ink">Check:</b> we convert that curve back into token amounts and compare them with an independent source:
          every open position of the pool, read separately from Solana (about 17,000 on SOL/USDC). The two totals match to 0.000%. The
          pool&apos;s vaults hold a little more than the positions do (on SOL/USDC about 99% of the SOL and 80–90% of the USDC is
          liquidity): the rest is fees LPs have earned but not yet collected, which stay in the vault until they do. Liquidity falls to
          exactly zero at both ends of the tick range, as it must. The planner shows these checks live for every pool.
        </p>
      </Section>

      <Section title="3. Replaying a range">
        <p>
          You choose a deposit and a range as a percentage around the entry price. For a past window, we open that range at the first
          candle&apos;s price, split the deposit into the token amounts a concentrated position needs, and compute its liquidity{" "}
          <Code>L</Code>. Then, for every hour:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <b className="text-ink">Fees</b> = hourly USD volume × LP fee (fee rate × (1 − protocol share), both read from the pool account) ×
            the fraction of the candle&apos;s high-low span inside your range × your share of liquidity there,{" "}
            <Code>L / (L + pool liquidity)</Code>.
          </li>
          <li>
            <b className="text-ink">Position value</b> uses the standard concentrated-liquidity formulas: below the range you hold only the base
            token, above it only the quote token, inside it a mix.
          </li>
          <li>
            <b className="text-ink">Holding</b> values the tokens you deposited, untouched, at each hour&apos;s price. Impermanent loss is
            position value minus holding value; &quot;LP vs holding&quot; adds the fees.
          </li>
        </ul>
        <p>
          The same range is then opened on every past day and held for your chosen period. The verdict uses how often it beat holding, its
          median time in range and its worst outcome across those windows, not a single lucky or unlucky start date.
        </p>
      </Section>

      <Section title="4. Suggested ranges">
        <p>
          We measure hourly volatility of log returns over the last 30 days and scale it to your holding period (σ × √hours). Tight, balanced
          and wide are ±0.5σ, ±1σ and ±2σ in log-price, so they adapt to each pool: a stablecoin pair gets ranges a fraction of a percent
          wide, a memecoin pair gets very wide ones.
        </p>
        <p>
          The range finder goes further. It builds a 10 × 10 grid of lower and upper bounds from 0.25σ to 3σ on each side and runs the full
          rolling replay for all 100 ranges (about 20 ms in the browser). Each cell shows how often that range beat holding, or its median
          result against holding. To avoid crowning a lucky outlier, the starred range is the one with the best average across itself and
          its neighbouring cells, so a small change to the bounds would not have changed the outcome much. The windows overlap and the
          sample is a few weeks long, so the grid is evidence about this pool&apos;s recent behaviour, not a forecast.
        </p>
      </Section>

      <Section title="5. Assumptions and limits">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Past liquidity is not stored on-chain. We assume LPs kept today&apos;s liquidity shape relative to the market price (positions
            follow the price), and read today&apos;s curve at the same percentage offset. This is more realistic than reading today&apos;s
            curve at old prices, where liquidity has since moved away.
          </li>
          <li>Within an hour, volume is spread evenly over the candle&apos;s high-low range.</li>
          <li>Hours without trades are filled with a flat candle and zero volume.</li>
          <li>Transaction fees, rebalancing, slippage on entry or exit, and reward emissions are not included.</li>
          <li>Results are simulations of past data, not predictions or financial advice.</li>
        </ul>
      </Section>

      <Section title="6. Opening a position">
        <p>
          The transaction is built with Orca&apos;s official <Code>@orca-so/whirlpools</Code> SDK on the server, for your wallet address. The
          server signs only with throwaway keys the SDK generates (the new position NFT mint and a temporary wrapped-SOL account). Your
          wallet shows and signs the transaction; no private key ever leaves it.
        </p>
      </Section>

      <p className="border-t border-line pt-8">
        <Link href="/" className="text-accent">← Plan a range</Link>
      </p>
    </article>
  );
}
