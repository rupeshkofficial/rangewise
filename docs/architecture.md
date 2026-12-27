# Architecture

RangeWise is a single Next.js app on Vercel. It has no database: every number is computed from two live sources, CoinGecko market data and the Solana chain, and cached at the CDN.

```mermaid
flowchart LR
  subgraph Browser
    UI[Planner, Range Board, My positions]
    W[Wallet: Phantom / Solflare / Backpack]
  end
  subgraph Server["Next.js on Vercel (server only)"]
    API["/api/* routes"]
    ENG[Replay engine<br/>backtest.ts, rangeGrid.ts]
    TX[Transaction builder<br/>orcaTx.ts, Orca SDK]
  end
  CG[(CoinGecko API<br/>on-chain endpoints)]
  SOL[(Solana RPC<br/>Whirlpool accounts)]
  UI -->|fetch| API
  API --> ENG
  API -->|pools, OHLCV, token info| CG
  API -->|pool, tick arrays, positions| SOL
  UI -->|plan| TX
  TX -->|unsigned tx| W
  W -->|signed tx| SOL
```

## Where each piece lives

| Path | What it does |
| --- | --- |
| `src/lib/coingecko.ts` | Server-side CoinGecko client. Pro or free Demo key, in-memory cache, one retry, 9 s timeout, last-good fallback. |
| `src/lib/whirlpool.ts` | Reads the Orca Whirlpool account (fee, tick spacing, `sqrtPrice`, liquidity), every tick array, vault balances, and sums all open positions. |
| `src/lib/clmm.ts` | Concentrated-liquidity math: ticks, prices, token amounts, liquidity for a deposit. |
| `src/lib/backtest.ts` | Hour-by-hour replay of a range, rolling 7-day windows, suggested ranges, verdicts. Pure functions, runs in the browser too. |
| `src/lib/rangeGrid.ts` | Range finder: 10 × 10 ranges sized to volatility, scored on every window; `robustBest` picks the best neighbourhood. |
| `src/lib/poolBundle.ts` | Everything one pool page needs, in one cached call, including the verification checks. |
| `src/lib/board.ts` | The Range Board: runs the engine across the top Orca pools. |
| `src/lib/positions.ts` | My positions: finds a wallet's position NFTs with Orca's SDK and values them. |
| `src/lib/orcaTx.ts` | Builds open-position and swap transactions with `@orca-so/whirlpools` for the user's wallet to sign. |
| `src/app/api/*` | Thin route handlers with CDN cache headers. See [api.md](api.md). |
| `tests/` | Unit tests for the math, the replay engine and the range finder (`npm test`). |

## Request flow: opening a pool page

1. The browser calls `/api/pool/{address}`.
2. The server reads the Whirlpool account and, in parallel, CoinGecko's pool details, 1,000 hourly candles (in token and USD terms) and token info for both mints.
3. It loads every tick array, rebuilds the liquidity curve, reads the vaults and sums every open position, then compares them (see [methodology.md](methodology.md#verification)).
4. The bundle goes back to the browser, which runs the replay locally, so sliders respond instantly.

## Caching

| Layer | Lifetime |
| --- | --- |
| CDN (`s-maxage`) | pools 5 min, pool 2 min, board 30 min; 6× longer on the free CoinGecko Demo plan |
| CDN stale-while-revalidate | up to 24 h, so a slow upstream never blocks a visitor |
| Server memory | CoinGecko responses and pool bundles for minutes; the board for 20 min |

## Keys and trust

API keys live only in server environment variables. Browser RPC traffic goes through `/api/rpc`, which allowlists methods. Transactions are signed only in the user's wallet. See [trust-model.md](trust-model.md).
