# Trust model and limitations

What you have to trust when you use RangeWise, and what you can check yourself.

| Area | Today | What you can verify |
| --- | --- | --- |
| Funds | RangeWise never holds funds. Positions are opened in Orca's program from your wallet. | The transaction in your wallet before you sign; the position NFT on Solscan. |
| Keys | No user keys reach the server. Server keys (CoinGecko, RPC) stay in environment variables. | The source: `src/lib/orcaTx.ts`, `src/app/api/rpc/route.ts`. |
| Transactions | Built with Orca's official `@orca-so/whirlpools` SDK, with slippage limits, signed only in your wallet. | Simulate first on devnet with the free test mode. |
| Pool state | Read live from Solana. | Every pool page cross-checks the liquidity curve against the sum of all open positions (0.000% difference on SOL/USDC). |
| Market data | CoinGecko hourly candles. | The latest close is compared with the on-chain price on every pool page. |
| Alerts | The Telegram bot stores only your Telegram chat id, the wallet addresses you ask it to watch, and each position's last status (in Upstash Redis). It never asks for keys or signatures. `/stop` deletes your wallets. | `src/lib/alerts/`; the bot only reads public Solana data. |
| Model | A replay of the past with stated assumptions (see [methodology.md](methodology.md)). | Unit tests in `tests/`; the Methodology page. |

## Known limitations

- **Past liquidity is estimated.** It isn't stored on-chain, so the replay uses today's liquidity shape. A historical liquidity dataset is on the [roadmap](roadmap.md).
- **Hourly resolution.** Volume within an hour is assumed to be spread evenly over its price range.
- **Not included:** gas, rebalancing, slippage, liquidity-mining rewards, and (on My positions) uncollected fees.
- **Orca only.** Raydium CLMM and Meteora DLMM are planned.
- **Evidence, not advice.** Past windows overlap and markets change.
