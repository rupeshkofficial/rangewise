# Public API

RangeWise's data endpoints are free, read-only and open (CORS `*`), so other apps, dashboards and bots can build on them. Responses are cached at the CDN; please cache on your side too.

Base URL: `https://rangewise-ebon.vercel.app`

## `GET /api/board`

The Range Board: replay, track record and range finder results for the top Orca pools. Refreshed about every 30 minutes.

```json
{
  "scannedAt": 1798015648147,
  "holdDays": 7,
  "stats": { "pools": 19, "rangesTested": 1900, "windowsReplayed": 67468, "positionsVerified": 26706 },
  "rows": [
    {
      "address": "HktfL7iwGKT5QHjywQkcDnZXScoh811k7akrMZJkCcEF",
      "pair": "SOL/WETH",
      "feePct": 0.05,
      "tvlUsd": 3300000,
      "volume24hUsd": 8600000,
      "movePct": 5.7,
      "stable": false,
      "lastWeek": { "feeAprPct": 60, "netVsHodlUsd": 5.28, "netVsHodlPct": 0.53, "timeInRangePct": 96 },
      "aprTrap": false,
      "balanced": { "lowerPct": -5.4, "upperPct": 5.7, "beatHodlPct": 74, "verdict": "good", "windows": 35 },
      "best": { "lowerPct": -6.7, "upperPct": 8.6, "beatHodlPct": 77, "medianNetVsHodlPct": 0.46 },
      "positions": 1508,
      "spark": [0.0389, 0.0388]
    }
  ],
  "hero": { "pair": "…", "points": [], "grid": {} }
}
```

All results assume a $1,000 deposit held for 7 days. `beatHodlPct` is the share of past windows in which the range ended ahead of holding. `aprTrap` is a high fee APR last week that still lost to holding.

## `GET /api/pool/{address}`

Everything RangeWise knows about one Orca Whirlpool: chain state, the liquidity curve (`segments`), 1,000 hourly candles, token risk and the verification results. This is what the planner replays in the browser.

## `GET /api/pools` and `GET /api/pools?q={query}`

Top Orca pools by 24h volume, or pools matching a symbol, name or address.

## `GET /api/pair?a={mintA}&b={mintB}`

Every Solana pool for a token pair, across DEXes, for comparison.

## `GET /api/positions?owner={wallet}&cluster={mainnet|devnet}`

Every Orca position a wallet holds: range, status (`in`, `edge`, `out`), token amounts and value. Uses public chain data only.

## Range alerts

The Telegram bot [@rualgbot](https://t.me/rualgbot) is the user-facing side. `GET /api/alerts/run` runs one check over every watched wallet (a GitHub Actions schedule calls it every 10 minutes; it runs at most once per 4 minutes). `POST /api/telegram` is Telegram's webhook and only accepts requests carrying the bot's secret.

## Attribution

Market data in these responses comes from [CoinGecko](https://www.coingecko.com/en/api). If you display it, credit CoinGecko next to it.
