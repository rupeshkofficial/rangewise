import type { BacktestResult, RiskFlag, RollingStats } from "./backtest";
import { pct, usd } from "./format";
import type { PoolBundle, TokenRisk } from "./types";

const STABLES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

function tokenFlags(sym: string, r: TokenRisk | null): RiskFlag[] {
  if (!r || STABLES.has(r.address)) return [];
  const out: RiskFlag[] = [];
  if (r.isHoneypot === "yes")
    out.push({ level: "danger", title: `${sym} flagged as a honeypot`, detail: "CoinGecko marks this token as possibly unsellable." });
  if (r.mintAuthority === "yes")
    out.push({ level: "warn", title: `${sym} can still be minted`, detail: "The mint authority is active, so new supply can be created at any time." });
  if (r.freezeAuthority === "yes")
    out.push({ level: "warn", title: `${sym} accounts can be frozen`, detail: "A freeze authority exists and could lock your tokens." });
  if (r.topTenHolderPct != null && r.topTenHolderPct > 70)
    out.push({ level: "warn", title: `${sym} is concentrated`, detail: `Top 10 holders own ${pct(r.topTenHolderPct, 0)} of supply. A few wallets can move the price.` });
  if (r.gtScore != null && r.gtScore < 40)
    out.push({ level: "warn", title: `Low trust score for ${sym}`, detail: `CoinGecko on-chain trust score is ${r.gtScore.toFixed(0)}/100.` });
  return out;
}

/** Plain-language risks for this pool and range, most severe first. */
export function riskFlags(b: PoolBundle, r: BacktestResult | null, roll: RollingStats | null, gapHours: number): RiskFlag[] {
  const f: RiskFlag[] = [];
  if (b.tvlUsd < 50_000)
    f.push({ level: "danger", title: "Thin pool", detail: `Only ${usd(b.tvlUsd, { compact: true })} of liquidity. Entering and exiting will move the price against you.` });
  else if (b.tvlUsd < 250_000)
    f.push({ level: "warn", title: "Small pool", detail: `${usd(b.tvlUsd, { compact: true })} of liquidity. Fee estimates swing more in small pools.` });

  const hours = b.candles.length + gapHours;
  if (hours && gapHours / hours > 0.2)
    f.push({ level: "warn", title: "Patchy trading", detail: `${pct((gapHours / hours) * 100, 0)} of hours had no trades. Fees here are lumpy and hard to predict.` });

  if (b.createdAt) {
    const ageDays = (Date.now() - Date.parse(b.createdAt)) / 86_400_000;
    if (ageDays < 30)
      f.push({ level: "warn", title: "Young pool", detail: `Created ${ageDays.toFixed(0)} days ago, so there is little history to test against.` });
  }

  if (r && r.feeAprPct > 50 && r.netVsHodlUsd < 0)
    f.push({
      level: "danger",
      title: "APR trap",
      detail: `Fees looked like ${pct(r.feeAprPct, 0)} APR, but price moves cost more: you would have ended ${usd(-r.netVsHodlUsd)} behind simply holding.`,
    });

  if (r && r.timeInRangePct < 50)
    f.push({ level: "warn", title: "Often out of range", detail: `In range only ${pct(r.timeInRangePct, 0)} of the time. Out of range you earn nothing and hold one token only.` });

  if (r && r.longestOutOfRangeHours >= 48)
    f.push({ level: "info", title: "Long idle stretches", detail: `Longest stretch out of range: ${(r.longestOutOfRangeHours / 24).toFixed(1)} days.` });

  if (roll && roll.worstNetVsHodlPct < -5)
    f.push({ level: "warn", title: "Bad weeks happen", detail: `Worst ${roll.holdDays}-day window ended ${pct(roll.worstNetVsHodlPct, 1)} vs holding.` });

  f.push(...tokenFlags(b.tokenA.symbol, b.risk.tokenA), ...tokenFlags(b.tokenB.symbol, b.risk.tokenB));
  const order = { danger: 0, warn: 1, info: 2 } as const;
  return f.sort((x, y) => order[x.level] - order[y.level]);
}
