# Methodology

How RangeWise turns market data and chain state into the numbers on screen. The same text, in more detail, is on the live [Methodology page](https://rangewise-ebon.vercel.app/methodology).

## Inputs

| Input | Source |
| --- | --- |
| Hourly open, high, low, close and USD volume, last 1,000 hours | CoinGecko `/onchain/networks/solana/pools/{pool}/ohlcv/hour`, once in token terms and once in USD |
| Fee rate, protocol fee share, tick spacing, current price | Orca Whirlpool account on Solana |
| Liquidity at every price | All tick arrays owned by the pool, on Solana |
| Token risk (holders, mint and freeze authority, honeypot) | CoinGecko `/onchain/networks/solana/tokens/{mint}/info` |

Missing hours (no trades) are filled flat with zero volume, so the replay never skips time.

## The replay

For a deposit `D` (USD) and a range from `lower` to `upper` around the entry price:

1. **Liquidity.** `L` is the liquidity that `D` buys in the range at the entry price (standard concentrated-liquidity formulas, `src/lib/clmm.ts`).
2. **Fees, every hour.**

   ```
   fees_h = volumeUsd_h × feeRate × (1 − protocolFeeRate) × overlap_h × L / (L + poolLiquidity_h)
   ```

   `overlap_h` is the share of the hour's high-low range that sat inside the range. `poolLiquidity_h` is the pool's liquidity at that price, read from today's curve at the same distance from the market price.
3. **Impermanent loss.** The position's value at the end against simply holding the tokens deposited at the start.
4. **Result.** `LP vs holding = position value + fees − holding value`.

## The track record

The same range is opened at the start of every day in the data and held for the chosen period (7 days by default), about 35 windows. RangeWise reports how often it beat holding, the median result, the worst window and the median time in range.

| Verdict | Rule |
| --- | --- |
| ✓ Looks reasonable | beat holding in ≥ 60% of windows, median time in range ≥ 60%, worst window better than −5% |
| ! Use caution | beat holding ≥ 60% but held back by the worst window or time out of range (the reason is stated), or a mixed 40–60% record |
| ✕ High risk | beat holding in fewer than 40% of windows |

An **APR trap** is flagged when the last week's fee APR was high (over 30%) but the range still ended more than $2 behind holding on $1,000.

## The range finder

Ten widths on each side, at 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5 and 3 standard deviations of the price move over the holding period, give 100 ranges. Each is replayed on every window. The star goes to the cell with the highest **average of itself and its neighbours**, so one lucky cell surrounded by poor ones can't win. If even the best range beat holding in fewer than half the windows, the app says so instead of recommending it.

## Verification

Every pool page shows these checks, computed live:

- **Price:** the latest CoinGecko close against the price from the Whirlpool's `sqrtPrice`.
- **Liquidity curve against positions:** the curve rebuilt from tick arrays is turned back into token amounts and compared with the sum of every open position in the pool, read separately. On SOL/USDC (over 17,000 positions) the two match to 0.000%.
- **Vaults:** the vaults hold slightly more than the curve accounts for. The difference is fees LPs have earned but not yet collected, so it's shown as information, not an error.

## Assumptions and limits

- Past liquidity isn't stored on-chain, so the replay assumes LPs kept today's liquidity shape around the market price.
- Volume within an hour is spread evenly over that hour's price range.
- Results exclude gas, rebalancing, slippage and liquidity-mining rewards.
- Past windows overlap and markets change: this is evidence, not a forecast.
