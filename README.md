# RangeWise

**Will your LP range beat holding? Find out before you deposit.**

[![CI](https://github.com/rupeshkofficial/rangewise/actions/workflows/ci.yml/badge.svg)](https://github.com/rupeshkofficial/rangewise/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Solana mainnet](https://img.shields.io/badge/Solana-mainnet-14F195)
![Orca Whirlpools](https://img.shields.io/badge/Orca-Whirlpools-ffd15c)

**[Live app](https://rangewise-ebon.vercel.app)** · **[Range Board](https://rangewise-ebon.vercel.app/board)** · **[My positions](https://rangewise-ebon.vercel.app/positions)** · **[Demo video (2 min)](https://youtu.be/aScfc9YzjWc)** · **[Docs](docs/)** · **[Public API](docs/api.md)**

RangeWise is a free, open-source planner for concentrated-liquidity positions on Orca Whirlpools. It replays any price range hour by hour on real CoinGecko market data against the pool's actual liquidity on Solana, tests it across every past week, and tells you which range wins, or when to just hold.

![RangeWise home: a live replay of the best range on a real pool](docs/home.png)

## The problem

On a concentrated-liquidity DEX, the APR shown on a pool page only counts fees. It ignores what the price move did to your tokens. A tight range on a volatile pair can earn a big APR and still leave you worse off than if you had simply held.

RangeWise's own scans show how common this is. On **23 December 2026**, across the top Orca pools:

- **ZEC/USDC** paid a **138% fee APR** in the past week and still ended **$7.40 behind holding** on a $1,000 position.
- For **3 of the 12** pools whose price actually moves, even the best of 100 ranges lost to holding in most past weeks. For those pools, the honest answer was "just hold".

Most LPs have no way to check this before they deposit. RangeWise gives them that check, for free.

## What it does

| Product | What you get |
| --- | --- |
| **[Planner](https://rangewise-ebon.vercel.app/pool/HktfL7iwGKT5QHjywQkcDnZXScoh811k7akrMZJkCcEF)** | Pick any Orca pool, a deposit and a range. See fees from your real share of on-chain liquidity, impermanent loss, time out of range, and how often the same range beat holding across every past week (about 35 windows). A plain verdict with risk flags: APR traps, thin pools, patchy trading, risky tokens. |
| **Range finder** | 100 ranges, sized to the pool's volatility, each replayed on every past week. The star goes to the range whose neighbours also held up, so one lucky result can't win. |
| **[Range Board](https://rangewise-ebon.vercel.app/board)** | Every 30 minutes, the engine runs across the top Orca pools (about 1,900 ranges and 67,000 past weeks per scan) and ranks where providing liquidity is working, where to just hold, and this week's APR traps. |
| **[My positions](https://rangewise-ebon.vercel.app/positions)** | Connect a wallet or paste any address. See every Orca position it holds on mainnet or devnet: in range, near the edge or earning nothing, what it holds now, and a one-click replay of its range. Shareable links: `/positions?owner=<wallet>`. |
| **[Range alerts](https://t.me/rualgbot)** | A Telegram bot, [@rualgbot](https://t.me/rualgbot): watch a wallet and get a message when any Orca position goes near the edge, out of range, or back in. One tap from My positions; read-only, no keys. |
| **Open a position** | Open the planned range on Orca in one transaction from Phantom, Solflare or Backpack, built with Orca's official SDK. A free devnet mode lets anyone try the full flow with faucet SOL. |
| **[Public API](docs/api.md)** | The board, pool data and positions as free, open JSON endpoints (CORS enabled) for other apps and bots. |

## Why it's a public good

- **Free to use.** No account, no wallet needed to plan, no paywall.
- **Open source** under the [MIT license](LICENSE), with [tests](tests/), [CI](.github/workflows/ci.yml) and [documentation](docs/).
- **Open data.** A [public API](docs/api.md) today; an open dataset of daily liquidity snapshots is on the [roadmap](docs/roadmap.md).
- **Built on Solana's open state:** every tick array and every open position of a pool is read live with a few RPC calls, so each number can be checked against the chain without a private indexer.

## Screenshots

| Range Board | Planner: replay, verdict and risk |
| --- | --- |
| ![Range Board](docs/board.png) | ![BONK/SOL planner](docs/bonk.png) |

**Range finder** (SOL/WETH): 100 ranges replayed across every past 7-day window; the star marks the most robust one.

![Range finder](docs/finder.png)

Full-page captures: [SOL/USDC](docs/planner-full.png) · [BONK/SOL](docs/bonk-full.png)

## How it works

```mermaid
flowchart LR
  UI[Browser: planner, board, positions] -->|fetch| API[Next.js API routes]
  API -->|pools, hourly OHLCV, token info| CG[(CoinGecko API)]
  API -->|Whirlpool, tick arrays, positions| SOL[(Solana)]
  API --> ENG[Replay engine + range finder]
  UI -->|planned range| TX[Orca SDK transaction] -->|sign in wallet| SOL
```

More in [docs/architecture.md](docs/architecture.md) and [docs/methodology.md](docs/methodology.md).

### How the CoinGecko API is used

All calls are server-side with caching; the key never reaches the browser. A paid key or a free Demo key both work.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/dexes/orca/pools` | Top Orca pools by 24h volume (home, Range Board) |
| `GET /onchain/search/pools?network=solana` | Search by token symbol, name or address |
| `GET /onchain/networks/solana/pools/{pool}` | Pool name, token metadata, liquidity, 24h volume, creation date |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=token` | 1,000 hourly candles in the pool's own orientation: the price path the replay runs on |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd` | Hourly USD volume (fee income) and USD prices (position and holding values) |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Every pool for the same pair across Solana DEXes |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Token risk: holder concentration, mint and freeze authority, honeypot flag |

CoinGecko is credited next to every section that shows its data, following the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

### How Solana is used

- **Pool state:** the Orca Whirlpool account is read directly for the fee rate, protocol fee share, tick spacing, `sqrtPrice` and active liquidity.
- **Full liquidity curve:** every tick array the pool owns is loaded (`getProgramAccounts`) to rebuild liquidity at every price. Your fee share each hour is `L / (L + pool liquidity)`.
- **Verification:** the curve is checked against the sum of every open position in the pool and against the vault balances, and CoinGecko's price against the on-chain `sqrtPrice`.
- **Positions:** a wallet's position NFTs are found with Orca's SDK (`fetchPositionsForOwner`) and valued from the live pool state.
- **Transactions:** open-position and swap transactions are built with `@orca-so/whirlpools` and signed in the user's wallet. Browser RPC calls go through an allowlisted proxy.

## Are the numbers right?

| Check | Result |
| --- | --- |
| Unit tests | 19 tests for the liquidity math, the replay engine and the range finder; [CI](.github/workflows/ci.yml) runs them on every push |
| CoinGecko last close vs on-chain price | within 0.15% on SOL/USDC |
| Rebuilt liquidity curve vs the sum of every open position | **0.000% difference** on SOL/USDC (17,000+ positions); about 27,000 positions checked per Range Board scan |
| Liquidity curve vs vault balances | the vaults hold slightly more: fees LPs have earned but not collected |
| Open-position transaction | simulated on mainnet: position created with the requested ticks |
| Real signed transaction | [opened from Phantom on devnet](https://solscan.io/tx/5Zx8riPdcNge6a7dVLHwUW2daxdeRiCjRhJjm6xKMQ1WVQjzT48zUFSkfSwmsPhBNNkjvy9hpvQnDgXWkFpRQ4YV?cluster=devnet) through the app: liquidity 239,177,357, range 19.78–25.55 |

The main assumption: past liquidity isn't stored on-chain, so the replay assumes LPs kept today's liquidity shape relative to the market price. All assumptions are in [docs/methodology.md](docs/methodology.md), and what you do and don't have to trust is in [docs/trust-model.md](docs/trust-model.md).

Re-run the checks yourself:

```bash
npm test                                                                                         # unit tests
npx tsx --env-file=.env.local --conditions=react-server scripts/sum-positions.ts <whirlpool>    # liquidity curve vs every position
npx tsx --env-file=.env.local --conditions=react-server scripts/verify-pool.ts <whirlpool>      # liquidity curve vs vaults
npx tsx --env-file=.env.local --conditions=react-server scripts/check-board.ts                  # run a Range Board scan
npx tsx --env-file=.env.local --conditions=react-server scripts/check-positions.ts <wallet> devnet  # a wallet's positions
```

## Run it locally

Requirements: Node.js 20 or newer, a CoinGecko API key (a [free Demo key](https://www.coingecko.com/en/api/pricing) works) and a Solana mainnet RPC URL that allows `getProgramAccounts` (a free Helius key works).

```bash
git clone https://github.com/rupeshkofficial/rangewise.git
cd rangewise
npm ci
cp .env.example .env.local   # then fill in a CoinGecko key and SOLANA_RPC_URL
npm run dev                  # http://localhost:3000
npm test                     # unit tests
```

To deploy on Vercel, import the repo and set the same environment variables. Turn on **Web Analytics** in the Vercel project to count visits (no cookies).

## Repository layout

```
src/
  app/                 pages (home, /board, /positions, /pool/[address], /methodology) and API routes
  components/          UI: planner, range finder, board widgets, positions
  lib/
    coingecko.ts       CoinGecko client (server-only, cached, Pro or Demo key)
    whirlpool.ts       Whirlpool and tick-array decoding, liquidity curve, position sums
    clmm.ts            concentrated-liquidity math
    backtest.ts        replay, rolling windows, suggested ranges, verdicts (runs in the browser)
    rangeGrid.ts       range finder
    board.ts           Range Board scan
    positions.ts       a wallet's Orca positions
    orcaTx.ts          Orca SDK transaction builder
tests/                 unit tests (vitest)
scripts/               verification and diagnostic scripts
docs/                  architecture, methodology, API, trust model, roadmap
```

## Roadmap

| Milestone | What ships |
| --- | --- |
| 1. Range alerts | ✅ Telegram alerts with one-tap re-plan links shipped ([@rualgbot](https://t.me/rualgbot)); next: a daily digest |
| 2. Real fees and P&L | Uncollected fees and each position's real result since opening against holding |
| 3. More DEXes | Raydium CLMM and Meteora DLMM in the planner, Range Board and My positions |
| 4. Open dataset and SDK | Daily liquidity snapshots as an open dataset; the engine as an npm package |

Details and success metrics: [docs/roadmap.md](docs/roadmap.md).

## History

RangeWise was built from 9 December 2026 for **Long Tail: a CoinGecko API Hackathon on Solana** (Trading & Financial Markets track). Since then it has grown into a product: the Range Board, My positions, a redesign, a public API, tests and CI. Write-up: [What I learned building it](https://dev.to/rupeshkofficial/98-apr-still-behind-holding-what-i-learned-building-an-lp-range-planner-on-coingecko-solana-2214).

### Build in public

- Dec 9, 2026: [SOL/USDC shows 60% fee APR, but the range lost $46 to just holding](https://x.com/rupeshk_kr/status/2130602837969146292)
- Dec 10, 2026: [Range finder: 100 ranges across every past week](https://x.com/rupeshk_kr/status/2130881144430481909)
- Dec 11, 2026: [The rebuilt liquidity curve matches all 17,280 SOL/USDC positions to 0.000%](https://x.com/rupeshk_kr/status/2131307055478948156)
- Dec 12, 2026: [SOL/USDC paid 112% APR last week, but no range beat holding most weeks](https://x.com/rupeshk_kr/status/2131668208935641215)
- Dec 13, 2026: [Shipped: redesigned app and the 3-minute demo video](https://x.com/rupeshk_kr/status/2132118985445609667) ([hackathon video](https://youtu.be/OCYJt9W8SCg))
- Dec 28, 2026: [Range Board and My positions: SOL/ZEC paid 99% APR last week, and LPs still ended $34 behind holding](https://x.com/rupeshk_kr/status/2137518871129260061)
- Dec 30, 2026: [Telegram range alerts: @rualgbot messages you when an Orca position goes out of range](https://x.com/rupeshk_kr/status/2138152120612475052)
- Dec 30, 2026: [2-minute product demo: Range Board, range finder, My positions and Telegram alerts](https://x.com/rupeshk_kr/status/2138246458990342429)

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License and author

[MIT](LICENSE). Built by [@rupeshk_kr](https://x.com/rupeshk_kr).

Data provided by [CoinGecko](https://www.coingecko.com/en/api?utm_source=rangewise&utm_medium=referral). Simulations of past data, not financial advice.
