# RangeWise

**Know what an Orca LP range would have earned and lost before you deposit.**

RangeWise is an LP range planner for Orca Whirlpools on Solana. Pick a pool, a deposit and a price range. RangeWise replays real hourly CoinGecko pool data against the liquidity it reads from the Solana chain, and shows:

- **fees** that range would have earned, using your actual share of the pool's on-chain liquidity
- **impermanent loss** against simply holding the same tokens
- **time out of range**, and the longest stretch earning nothing
- **every past week** the same range could have been opened, and how often it beat holding
- a **range finder** that replays 100 ranges across every past window and stars the most robust one, the range whose neighbours also held up
- a plain **verdict** and **risk flags**: APR traps, thin pools, patchy trading, risky tokens

It suggests tight, balanced and wide ranges sized to the pool's real volatility, compares the same range across every Orca pool for the pair, and opens the position from your wallet in one transaction.

**New since the hackathon:**
- **[Range Board](https://rangewise-ebon.vercel.app/board):** every 30 minutes RangeWise scans the top Orca pools, runs the range finder on each across every past week (about 1,900 ranges and 67,000 past weeks per scan, with 27,000 LP positions verified on Solana), and ranks where providing liquidity is working and where to just hold. It also flags this week's APR traps.
- **[My positions](https://rangewise-ebon.vercel.app/positions):** connect a wallet (or paste any address) to see every Orca position it holds, on mainnet or devnet. Each one shows whether it's in range, near the edge or earning nothing, what it holds now, and a one-click replay of its range on real history.
- A redesigned, light interface with a live replay of the best range on the home page.

> Built for **Long Tail: a CoinGecko API Hackathon on Solana**, Trading & Financial Markets track.
> Live app: **https://rangewise-ebon.vercel.app** · Demo video: **https://youtu.be/OCYJt9W8SCg** · Write-up: **[What I learned building it](https://dev.to/rupeshkofficial/98-apr-still-behind-holding-what-i-learned-building-an-lp-range-planner-on-coingecko-solana-2214)**

![Planner for SOL/USDC](docs/planner.png)

## Who it's for

New and part-time liquidity providers who see "136% APR" on a pool page and deposit without knowing that a narrow range on a volatile pair often loses more to price moves than it earns in fees. RangeWise answers the question they should ask first: *in the last few weeks, would this exact range have beaten just holding, and how often?*

## Screenshots

| Home: live replay of the best range | Range Board |
| --- | --- |
| ![Home](docs/home.png) | ![Range Board](docs/board.png) |

![BONK/SOL planner: replay, verdict and risk](docs/bonk.png)

**Range finder** (SOL/WETH): 100 ranges replayed across every past 7-day window; the star marks the most robust one.

![Range finder](docs/finder.png)

Full-page captures: [SOL/USDC](docs/planner-full.png) · [BONK/SOL](docs/bonk-full.png)

## How the CoinGecko API is used

CoinGecko data drives every number on the page. All calls are server-side with an in-memory cache; the key never reaches the browser.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/dexes/orca/pools` | Top Orca pools by 24h volume on the home page |
| `GET /onchain/search/pools?network=solana` | Search by token symbol, name or address |
| `GET /onchain/networks/solana/pools/{pool}` | Pool name, token metadata, liquidity (TVL), 24h volume, creation date |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=token&token={mintA}` | 1,000 hourly candles priced in the pool's own orientation: the price path the replay runs on |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd&token={mintA}` | Hourly USD volume (fee income) and USD prices (position and holding values) |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Every pool for the same pair across Solana DEXes, for the comparison table |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Token risk: trust score, holder concentration, mint and freeze authority, honeypot flag |

Volatility from the candles sizes the suggested ranges. Hourly volume times your liquidity share is the fee model. The rolling replay opens the same range on every past day in the CoinGecko history. CoinGecko is credited right below every section that shows its data, following the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## How Solana is used

- **On-chain pool state.** The app reads the Orca Whirlpool account directly: fee rate, protocol fee share, tick spacing, current `sqrtPrice` and active liquidity. CoinGecko does not publish the fee tier, so the fee model depends on this read.
- **Full liquidity curve.** It loads every tick array the pool owns (`getProgramAccounts`, both the fixed and the newer dynamic layouts) and rebuilds active liquidity at every price. Your fee share in each hour is `L / (L + pool liquidity)`.
- **Verification against the chain.** It turns that curve back into token amounts and compares them with the sum of every open position in the pool (read separately from the chain) and with the vault balances, and checks the latest CoinGecko price against the on-chain `sqrtPrice`. Both results appear on the page under **Are the numbers right?**
- **Wallet and transaction.** Connect Phantom, Solflare or Backpack and open the planned range on Orca in one transaction. It is built with Orca's official `@orca-so/whirlpools` SDK and mints a position NFT and deposits both tokens. Browser RPC calls go through an allowlisted server proxy, so the RPC key stays private.
- **Free devnet test.** A **Devnet test** switch opens the same percentage range on Orca's devnet SOL/devUSDC Whirlpool with free faucet SOL. If the wallet has no devUSDC, a first step swaps a little devnet SOL for it on that pool (Orca SDK `swapInstructions`). Both transactions are real, signed and confirmed on devnet, so anyone can try the full flow without risking money.

## Are the numbers right?

The Trading track asks whether the numbers are right and whether the risk is handled. What RangeWise checks:

| Check | SOL/USDC result (Dec 9, 2026) |
| --- | --- |
| CoinGecko last close vs on-chain price | within 0.15% |
| Rebuilt liquidity curve vs the sum of all 17,283 open positions | 219,283.88 SOL and 1,087,955.03 USDC in both: **0.000% difference** |
| Rebuilt liquidity curve vs vault balances | 98.9% of SOL, 79% of USDC: the rest is fees LPs have earned but not collected, which stay in the vault |
| Liquidity at the ends of the tick range | exactly 0, as expected |
| Open-position transaction | simulated on mainnet: position created with the requested ticks and non-zero liquidity |
| Devnet test flow | swap and open-position simulated on devnet: position liquidity 232,781,403 at the planned ticks |
| Real signed transaction | [opened from Phantom on devnet](https://solscan.io/tx/5Zx8riPdcNge6a7dVLHwUW2daxdeRiCjRhJjm6xKMQ1WVQjzT48zUFSkfSwmsPhBNNkjvy9hpvQnDgXWkFpRQ4YV?cluster=devnet) through the app: 0.1 SOL + 2.198 devUSDC deposited, liquidity 239,177,357, range 19.78 – 25.55 (planned −11.6% / +13.1%, rounded to the pool's 64-tick spacing) |

Assumptions are listed on the page and in [/methodology](src/app/methodology/page.tsx). The main one: past liquidity isn't stored on-chain, so the replay assumes LPs kept today's liquidity shape *relative to the market price*. Results are simulations of past data, not financial advice.

You can re-run the checks yourself:

```bash
npx tsx --env-file=.env.local --conditions=react-server scripts/verify-pool.ts <whirlpool>      # liquidity curve vs vaults
npx tsx --env-file=.env.local --conditions=react-server scripts/sum-positions.ts <whirlpool>    # liquidity curve vs every position
npx tsx --env-file=.env.local --conditions=react-server scripts/check-backtest.ts <whirlpool>   # replay sanity numbers
npx tsx --env-file=.env.local --conditions=react-server scripts/simulate-open.ts <funded wallet> # open-position tx on mainnet, unsigned simulation
npx tsx --conditions=react-server scripts/simulate-devnet.ts [devnet wallet]                     # devnet swap + open-position, unsigned simulation
```

## Run it locally

Requirements: Node.js 20 or newer, a CoinGecko API key (Analyst plan or higher, because on-chain endpoints are used) and a Solana mainnet RPC URL that allows `getProgramAccounts` (a free Helius key works).

```bash
git clone https://github.com/rupeshkofficial/rangewise.git
cd rangewise
npm install
cp .env.example .env.local   # then fill in COINGECKO_API_KEY and SOLANA_RPC_URL
npm run dev                  # http://localhost:3000
```

Open a pool from the list, or go straight to one, for example `/pool/Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE` (SOL/USDC).

To deploy on Vercel, import the repo and set the same two environment variables.

## Architecture

```
src/
  app/
    page.tsx                  home: pool search and top Orca pools
    pool/[address]/page.tsx   the planner
    methodology/page.tsx      how the numbers are made
    api/pools                 CoinGecko pool list and search
    api/pool/[address]        one bundle: candles + chain state + liquidity curve + checks + token risk
    api/pair                  all pools for the pair (CoinGecko) flagged if simulatable (chain)
    api/open-position         builds the Orca open-position transaction for the user's wallet (mainnet or devnet)
    api/swap                  devnet test only: swap devnet SOL for devUSDC on Orca
    api/devnet-pool           live state of the devnet test pool
    api/rpc                   allowlisted RPC proxy for the browser wallet flow
  lib/
    coingecko.ts              CoinGecko client (server-only, cached)
    whirlpool.ts              Whirlpool and tick-array decoding, liquidity curve
    clmm.ts                   concentrated-liquidity math
    backtest.ts               replay, rolling windows, suggested ranges, verdict (runs in the browser)
    risk.ts                   plain-language risk flags
    orcaTx.ts                 Orca SDK transaction builder
```

The replay runs in the browser, so changing the range, deposit or holding period updates every number instantly without new API calls.

## Built during the hackathon

Everything in this repository was written during the build window (from 9 December 2026). There is no earlier project.

## Author

X: [@rupeshk_kr](https://x.com/rupeshk_kr)

## Build in public

- Dec 9, 2026: [SOL/USDC shows 60% fee APR, but the range lost $46 to just holding](https://x.com/rupeshk_kr/status/2130602837969146292)
- Dec 10, 2026: [Range finder: 100 ranges across every past week; on Bonk/SOL a −9% / +12% range beat holding in 86% of windows](https://x.com/rupeshk_kr/status/2130881144430481909)
- Dec 11, 2026: [Are the numbers right? The rebuilt liquidity curve matches all 17,280 SOL/USDC positions to 0.000%](https://x.com/rupeshk_kr/status/2131307055478948156)
- Dec 12, 2026: [SOL/USDC paid 112% APR last week, but no range beat holding most weeks: sometimes the answer is just hold](https://x.com/rupeshk_kr/status/2131668208935641215)
- Dec 13, 2026: [Shipped: redesigned app and the 3-minute demo video](https://x.com/rupeshk_kr/status/2132118985445609667)

Data provided by [CoinGecko](https://www.coingecko.com/en/api?utm_source=rangewise&utm_medium=referral). Not financial advice.
