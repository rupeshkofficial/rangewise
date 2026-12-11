// Pure backtest engine. Runs in the browser so sliders respond instantly.
import { amountsForLiquidity, liquidityForValue, positionValueB } from "./clmm";

export interface CandleIn {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  volumeUsd: number;
  usdA: number;
}

export interface Segment {
  price: number;
  liquidity: number;
}

export interface PoolModel {
  /** Pool fee as a fraction (before protocol cut). */
  feeRate: number;
  /** Share of the fee kept by the protocol, as a fraction. */
  protocolFeeRate: number;
  /** Active-liquidity step function from chain, ascending by price (human units). */
  segments: Segment[];
  /** Price at which `segments` was read (chain price now). */
  mapPrice: number;
}

export interface Strategy {
  /** Lower bound as % from entry price, e.g. -10. */
  lowerPct: number;
  /** Upper bound as % from entry price, e.g. +10. */
  upperPct: number;
  depositUsd: number;
}

export interface SeriesPoint {
  t: number;
  price: number;
  lower: number;
  upper: number;
  lpUsd: number; // position value + fees earned so far
  hodlUsd: number;
  feesUsd: number;
  inRange: boolean;
}

export interface BacktestResult {
  hours: number;
  days: number;
  entryPrice: number;
  lower: number;
  upper: number;
  depositUsd: number;
  feesUsd: number;
  positionUsd: number; // value of tokens at the end, before fees
  hodlUsd: number;
  /** Position value vs simply holding the deposited tokens (negative = impermanent loss). */
  ilUsd: number;
  ilPct: number;
  /** LP (position + fees) minus HODL. Positive = LP beat holding. */
  netVsHodlUsd: number;
  netVsHodlPct: number;
  /** LP (position + fees) minus the original deposit in USD. */
  pnlUsd: number;
  pnlPct: number;
  feeAprPct: number;
  timeInRangePct: number;
  longestOutOfRangeHours: number;
  avgPoolShare: number;
  series: SeriesPoint[];
}

/** Fills missing hours (no trades) with a flat candle and zero volume. Oldest first. */
export function fillHourlyGaps(candles: CandleIn[]): { candles: CandleIn[]; gapHours: number } {
  if (candles.length === 0) return { candles, gapHours: 0 };
  const out: CandleIn[] = [];
  let gapHours = 0;
  for (let i = 0; i < candles.length; i++) {
    const cur = candles[i];
    if (i > 0) {
      const prev = out[out.length - 1];
      for (let t = prev.t + 3600; t < cur.t; t += 3600) {
        out.push({ t, o: prev.c, h: prev.c, l: prev.c, c: prev.c, volumeUsd: 0, usdA: prev.usdA });
        gapHours++;
      }
    }
    out.push(cur);
  }
  return { candles: out, gapHours };
}

/** Binary search in the liquidity step function. */
function liquidityAt(segments: Segment[], price: number): number {
  let lo = 0;
  let hi = segments.length - 1;
  if (hi < 0 || price < segments[0].price) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segments[mid].price <= price) lo = mid;
    else hi = mid - 1;
  }
  return segments[lo].liquidity;
}

/**
 * Pool liquidity at `price` when the market price was `marketPrice`.
 * Assumes LPs keep the same distribution *relative* to the market price as they have today
 * (positions follow price), so we read today's map at the same % offset.
 */
function poolLiquidity(model: PoolModel, price: number, marketPrice: number): number {
  return liquidityAt(model.segments, price * (model.mapPrice / marketPrice));
}

export function runBacktest(
  candles: CandleIn[],
  model: PoolModel,
  strategy: Strategy,
  startIdx: number,
  endIdx: number, // exclusive
  withSeries = true,
): BacktestResult | null {
  if (endIdx - startIdx < 2) return null;
  const first = candles[startIdx];
  const entry = first.o;
  const lower = entry * (1 + strategy.lowerPct / 100);
  const upper = entry * (1 + strategy.upperPct / 100);
  if (!(lower > 0) || !(upper > lower)) return null;

  const usdB = (c: CandleIn) => (c.usdA > 0 ? c.usdA / c.c : 0);
  const usdB0 = usdB(first);
  if (!(usdB0 > 0)) return null;
  const L = liquidityForValue(strategy.depositUsd / usdB0, entry, lower, upper);
  const amt0 = amountsForLiquidity(L, entry, lower, upper);
  const lpFee = model.feeRate * (1 - model.protocolFeeRate);

  let fees = 0;
  let inRangeHours = 0;
  let longestOut = 0;
  let currentOut = 0;
  let shareSum = 0;
  let shareN = 0;
  const series: SeriesPoint[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const k = candles[i];
    // Fraction of the hour's traded price span that sat inside our range.
    const ovLo = Math.max(k.l, lower);
    const ovHi = Math.min(k.h, upper);
    let f: number;
    if (k.h > k.l) f = Math.max(0, ovHi - ovLo) / (k.h - k.l);
    else f = k.c >= lower && k.c <= upper ? 1 : 0;

    if (f > 0 && k.volumeUsd > 0) {
      const mid = (ovLo + ovHi) / 2 || k.c;
      const market = (k.h + k.l) / 2 || k.c;
      const pool = poolLiquidity(model, mid, market);
      const share = L / (L + pool);
      fees += k.volumeUsd * lpFee * f * share;
      shareSum += share;
      shareN++;
    }

    const inRange = k.c >= lower && k.c <= upper;
    if (inRange) {
      inRangeHours++;
      currentOut = 0;
    } else {
      currentOut++;
      longestOut = Math.max(longestOut, currentOut);
    }

    if (withSeries) {
      const ub = usdB(k);
      series.push({
        t: k.t,
        price: k.c,
        lower,
        upper,
        lpUsd: positionValueB(L, k.c, lower, upper) * ub + fees,
        hodlUsd: (amt0.a * k.c + amt0.b) * ub,
        feesUsd: fees,
        inRange,
      });
    }
  }

  const last = candles[endIdx - 1];
  const ubEnd = usdB(last);
  const positionUsd = positionValueB(L, last.c, lower, upper) * ubEnd;
  const hodlUsd = (amt0.a * last.c + amt0.b) * ubEnd;
  const hours = endIdx - startIdx;
  const days = hours / 24;
  const dep = strategy.depositUsd;
  return {
    hours,
    days,
    entryPrice: entry,
    lower,
    upper,
    depositUsd: dep,
    feesUsd: fees,
    positionUsd,
    hodlUsd,
    ilUsd: positionUsd - hodlUsd,
    ilPct: hodlUsd > 0 ? ((positionUsd - hodlUsd) / hodlUsd) * 100 : 0,
    netVsHodlUsd: positionUsd + fees - hodlUsd,
    netVsHodlPct: hodlUsd > 0 ? ((positionUsd + fees - hodlUsd) / hodlUsd) * 100 : 0,
    pnlUsd: positionUsd + fees - dep,
    pnlPct: ((positionUsd + fees - dep) / dep) * 100,
    feeAprPct: (fees / dep) * (365 / days) * 100,
    timeInRangePct: (inRangeHours / hours) * 100,
    longestOutOfRangeHours: longestOut,
    avgPoolShare: shareN ? shareSum / shareN : 0,
    series,
  };
}

export interface RollingStats {
  windows: number;
  holdDays: number;
  beatHodlPct: number; // % of windows where LP (incl. fees) beat holding
  profitablePct: number; // % of windows where LP ended above the deposit in USD
  medianNetVsHodlPct: number;
  worstNetVsHodlPct: number;
  bestNetVsHodlPct: number;
  medianTimeInRangePct: number;
  medianFeeAprPct: number;
  results: Array<{ t: number; netVsHodlPct: number; timeInRangePct: number }>;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Opens the same strategy at every day boundary and holds it `holdDays`. */
export function rollingWindows(
  candles: CandleIn[],
  model: PoolModel,
  strategy: Strategy,
  holdDays: number,
  stepHours = 24,
): RollingStats | null {
  const len = Math.round(holdDays * 24);
  const res: Array<{ t: number; netVsHodlPct: number; timeInRangePct: number; feeAprPct: number; pnlPct: number }> = [];
  for (let s = 0; s + len <= candles.length; s += stepHours) {
    const r = runBacktest(candles, model, strategy, s, s + len, false);
    if (r) res.push({ t: candles[s].t, netVsHodlPct: r.netVsHodlPct, timeInRangePct: r.timeInRangePct, feeAprPct: r.feeAprPct, pnlPct: r.pnlPct });
  }
  if (!res.length) return null;
  const net = res.map((r) => r.netVsHodlPct);
  return {
    windows: res.length,
    holdDays,
    beatHodlPct: (res.filter((r) => r.netVsHodlPct > 0).length / res.length) * 100,
    profitablePct: (res.filter((r) => r.pnlPct > 0).length / res.length) * 100,
    medianNetVsHodlPct: median(net),
    worstNetVsHodlPct: Math.min(...net),
    bestNetVsHodlPct: Math.max(...net),
    medianTimeInRangePct: median(res.map((r) => r.timeInRangePct)),
    medianFeeAprPct: median(res.map((r) => r.feeAprPct)),
    results: res.map(({ t, netVsHodlPct, timeInRangePct }) => ({ t, netVsHodlPct, timeInRangePct })),
  };
}

/** Hourly volatility of log returns over the candles. */
export function hourlyVolatility(candles: CandleIn[]): number {
  const r: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].c > 0 && candles[i - 1].c > 0) r.push(Math.log(candles[i].c / candles[i - 1].c));
  }
  if (r.length < 2) return 0;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
}

export interface Suggestion {
  key: "tight" | "balanced" | "wide";
  label: string;
  description: string;
  lowerPct: number;
  upperPct: number;
}

/**
 * Three ranges sized from realised volatility over the holding period:
 * +-0.5 sigma (tight), +-1 sigma (balanced), +-2 sigma (wide), symmetric in log-price.
 */
export function suggestRanges(candles: CandleIn[], holdDays: number): Suggestion[] {
  const sigma = hourlyVolatility(candles) * Math.sqrt(holdDays * 24);
  const mk = (k: number) => {
    const w = Math.min(k * sigma, 2.5); // cap so the lower bound stays far above zero
    return { lowerPct: (Math.exp(-w) - 1) * 100, upperPct: (Math.exp(w) - 1) * 100 };
  };
  return [
    { key: "tight", label: "Tight", description: "Most fees while in range, but goes out of range often.", ...mk(0.5) },
    { key: "balanced", label: "Balanced", description: "Sized to one standard move over your holding period.", ...mk(1) },
    { key: "wide", label: "Wide", description: "Rarely out of range, earns less per dollar.", ...mk(2) },
  ];
}

export type Verdict = "good" | "caution" | "high";

export interface RiskFlag {
  level: "info" | "warn" | "danger";
  title: string;
  detail: string;
}

export function verdictFor(stats: RollingStats | null): { verdict: Verdict; headline: string } {
  if (!stats) return { verdict: "caution", headline: "Not enough history to judge this range." };
  const { beatHodlPct, medianTimeInRangePct, worstNetVsHodlPct } = stats;
  if (beatHodlPct >= 60 && medianTimeInRangePct >= 60 && worstNetVsHodlPct > -5)
    return { verdict: "good", headline: `Beat holding in ${beatHodlPct.toFixed(0)}% of past ${stats.holdDays}-day windows.` };
  if (beatHodlPct >= 60) {
    // Wins often, but something else holds it back: say what.
    const why =
      worstNetVsHodlPct <= -5
        ? `but the worst one ended ${Math.abs(worstNetVsHodlPct).toFixed(1)}% behind holding`
        : `but it was out of range ${(100 - medianTimeInRangePct).toFixed(0)}% of the time in a typical window`;
    return { verdict: "caution", headline: `Beat holding in ${beatHodlPct.toFixed(0)}% of past ${stats.holdDays}-day windows, ${why}.` };
  }
  if (beatHodlPct >= 40)
    return { verdict: "caution", headline: `Mixed: beat holding in only ${beatHodlPct.toFixed(0)}% of past ${stats.holdDays}-day windows.` };
  return { verdict: "high", headline: `Lost to simply holding in ${(100 - beatHodlPct).toFixed(0)}% of past ${stats.holdDays}-day windows.` };
}
