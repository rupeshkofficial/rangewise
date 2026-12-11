import type { BacktestResult } from "@/lib/backtest";
import { dateTime, num, pct, price as fmtPrice } from "@/lib/format";
import type { PoolBundle } from "@/lib/types";

function Check({ ok, title, detail }: { ok: boolean | "info"; title: string; detail: React.ReactNode }) {
  const color = ok === "info" ? "var(--text-secondary)" : ok ? "var(--good)" : "var(--warning)";
  const icon = ok === "info" ? "i" : ok ? "✓" : "!";
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-bg" style={{ background: color }}>
        {icon}
      </span>
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="tabular text-sm text-ink-2">{detail}</div>
      </div>
    </li>
  );
}

export default function VerificationPanel({ bundle: b, gapHours, result }: { bundle: PoolBundle; gapHours: number; result: BacktestResult | null }) {
  const v = b.verification;
  const coverA = v.vaultA > 0 ? v.mapAmountA / v.vaultA : 0;
  const coverB = v.vaultB > 0 ? v.mapAmountB / v.vaultB : 0;
  const lpFee = b.chain.feeRate * (1 - b.chain.protocolFeeRate);
  const rel = (x: number, y: number) => (Math.max(x, y) > 0 ? (Math.abs(x - y) / Math.max(x, y)) * 100 : 0);
  // Largest relative gap between the rebuilt curve and the position sum, across both tokens.
  const posDiff = v.positions ? Math.max(rel(v.mapAmountA, v.positions.amountA), rel(v.mapAmountB, v.positions.amountB)) : 0;
  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4">
      <h3 className="font-medium">Are the numbers right?</h3>
      <p className="mt-0.5 text-xs text-ink-2">
        Every input is cross-checked between CoinGecko and Solana before the replay runs. Read on {dateTime(b.fetchedAt / 1000)}.
      </p>
      <ul className="mt-3 space-y-3">
        <Check
          ok={Math.abs(v.priceDiffPct) < 1}
          title="CoinGecko price matches the chain"
          detail={
            <>
              Latest CoinGecko close {fmtPrice(v.coingeckoPrice)} vs Whirlpool sqrtPrice {fmtPrice(v.chainPrice)} ({pct(v.priceDiffPct, 3, true)}).
            </>
          }
        />
        {v.positions && (
          <Check
            ok={v.mapComplete && posDiff < 0.5}
            title="Liquidity curve matches every LP position"
            detail={
              <>
                {num(v.initializedTicks, 0)} initialized ticks from {v.tickArraysLoaded} tick arrays rebuild {num(v.mapAmountA, 2)} {b.tokenA.symbol}{" "}
                and {num(v.mapAmountB, 2)} {b.tokenB.symbol}. Summing all {num(v.positions.count, 0)} open positions, read separately from Solana,
                gives {num(v.positions.amountA, 2)} and {num(v.positions.amountB, 2)} (difference {pct(posDiff, 3)}).
              </>
            }
          />
        )}
        <Check
          ok={v.positions ? "info" : v.mapComplete && coverA > 0.9 && coverB > 0.8}
          title={v.positions ? "Pool vaults hold liquidity plus unclaimed fees" : "Liquidity map accounts for the pool's tokens"}
          detail={
            <>
              The rebuilt liquidity accounts for {pct(coverA * 100, 1)} of the {b.tokenA.symbol} and {pct(coverB * 100, 1)} of the{" "}
              {b.tokenB.symbol} in the pool vaults. The rest is fees LPs have earned but not yet collected, which stay in the vault until they
              do.
            </>
          }
        />
        <Check
          ok
          title="Fee tier read from the pool account"
          detail={
            <>
              {pct(b.chain.feeRate * 100, 2)} swap fee, of which {pct(b.chain.protocolFeeRate * 100, 0)} goes to the protocol, so LPs earn{" "}
              {pct(lpFee * 100, 3)} of volume. Tick spacing {b.chain.tickSpacing}.
            </>
          }
        />
        <Check
          ok={gapHours / Math.max(1, b.candles.length + gapHours) < 0.2}
          title="Hourly history"
          detail={
            <>
              {num(b.candles.length, 0)} hourly CoinGecko candles ({(b.candles.length / 24).toFixed(0)} days); {gapHours} hours with no trades
              were filled flat with zero volume.
            </>
          }
        />
        <Check
          ok="info"
          title="Assumptions in the replay"
          detail={
            <>
              Past liquidity is unknown on-chain, so the replay assumes LPs kept today&apos;s liquidity shape around the market price. Within
              each hour, volume is spread evenly over the candle&apos;s high-low range. Results are simulations of fees and price moves; they
              exclude gas, rebalancing and slippage.
              {result && <> Your position averages {(result.avgPoolShare * 100).toFixed(4)}% of active liquidity in range.</>}
            </>
          }
        />
      </ul>
    </div>
  );
}
