# Roadmap

RangeWise is free and open source. This roadmap is the plan for the next four months; each milestone ships to the live app and the public API.

## Shipped

| Date | What |
| --- | --- |
| Dec 9–13, 2026 | Planner: hour-by-hour replay, track record across every past week, verdicts and risk flags. Range finder (100 ranges). Chain verification (liquidity curve = sum of all positions). Open a position from the wallet (mainnet, plus a free devnet test). Built for the CoinGecko × Superteam Long Tail hackathon. |
| Dec 23, 2026 | Range Board: the engine runs across the top Orca pools every 30 minutes and flags APR traps. |
| Dec 23, 2026 | My positions: any wallet's Orca positions, live status, and a one-click replay of each range. |
| Dec 27, 2026 | Open-source hygiene: MIT license, unit tests and CI, docs, a free public API, support for CoinGecko's free plan. |
| Dec 29, 2026 | Share a planner result on X, live Range Board link previews, an LP feedback form. |
| Dec 30, 2026 | Milestone 1, first part: [@rualgbot](https://t.me/rualgbot) Telegram alerts when a watched position goes near the edge, out of range, or back in. One tap from My positions. |

## Next

### Milestone 1: Range alerts (month 1)
LPs lose money while a position sits out of range and they don't notice.
- ✅ Telegram bot ([@rualgbot](https://t.me/rualgbot)): subscribe a wallet and get a message when any position goes near the edge, out of range, or back in. Shipped Dec 30, 2026.
- ✅ One-tap re-plan link in each alert: opens the planner at today's price with the range finder's suggestion. Shipped Dec 30, 2026.
- Daily digest: position status, fees earned since opening, and how the range compares with holding.
- **Done when:** the bot is public and documented, and alerts fire within 15 minutes of a position leaving its range.

### Milestone 2: Real fees and P&L on My positions (month 2)
- Uncollected fees computed from the pool's fee growth and tick data.
- Each position's real result since opening against holding the tokens deposited.
- **Done when:** fees match Orca's own UI within 1% on a sample of positions.

### Milestone 3: More DEXes (month 3)
- Raydium CLMM and Meteora DLMM pools in the planner, the Range Board and My positions.
- Same-pair comparison across DEXes with the same replay.
- **Done when:** the top pools on all three DEXes appear on the Range Board with verification checks.

### Milestone 4: Open liquidity dataset and SDK (month 4)
- Daily snapshots of each top pool's liquidity curve, published as an open dataset, so replays stop assuming today's liquidity shape. Anyone can use it.
- `rangewise` npm package: the replay engine and range finder as a library, with docs.
- **Done when:** the dataset is public with daily updates, and the package is on npm with examples.

## How we measure success

- Weekly active users of the planner, the Range Board and My positions (Vercel Web Analytics).
- Number of wallets subscribed to alerts.
- Public API requests per week.
- Feedback from LPs: at least 20 interviews or survey responses before Milestone 2.
