// The Range Board: runs RangeWise's replay and range finder across the top Orca pools,
// so the home page can show where providing liquidity is working today and where holding wins.
import "server-only";
import { fillHourlyGaps, rollingWindows, runBacktest, suggestRanges, verdictFor, type Verdict } from "./backtest";
import { getTopOrcaPools, isDemoPlan } from "./coingecko";
import { loadPoolBundle } from "./poolBundle";
import { GRID_SIGMAS, holdSigma, rangeGrid, robustBest } from "./rangeGrid";

export const BOARD_HOLD_DAYS = 7;
const DEPOSIT = 1000;
// The free Demo plan has a monthly call cap: scan fewer pools, less often.
const maxPools = () => (isDemoPlan() ? 12 : 20);
const MIN_TVL = 100_000;
const CONCURRENCY = 3;
const ttlMs = () => (isDemoPlan() ? 6 * 60 : 20) * 60 * 1000;

export interface BoardRow {
  address: string;
  pair: string;
  tokenA: { symbol: string; image: string | null };
  tokenB: { symbol: string; image: string | null };
  feePct: number;
  tvlUsd: number;
  volume24hUsd: number;
  /** One typical move over the holding period, in %. */
  movePct: number;
  /** Pairs that barely move (pegged assets); they almost always "win" and are listed apart. */
  stable: boolean;
  lastWeek: { feeAprPct: number; netVsHodlUsd: number; netVsHodlPct: number; timeInRangePct: number };
  aprTrap: boolean;
  balanced: { lowerPct: number; upperPct: number; beatHodlPct: number; verdict: Verdict; windows: number };
  best: { lowerPct: number; upperPct: number; beatHodlPct: number; medianNetVsHodlPct: number } | null;
  positions: number | null;
  /** Last 7 days of hourly closes, every 2nd hour, for sparklines. */
  spark: number[];
}

export interface HeroReplay {
  address: string;
  pair: string;
  quote: string;
  lowerPct: number;
  upperPct: number;
  lower: number;
  upper: number;
  /** Every 2nd hour of the last 7 days. */
  points: Array<{ t: number; price: number; feesUsd: number; netVsHodlUsd: number; inRange: boolean }>;
  feesUsd: number;
  feeAprPct: number;
  netVsHodlUsd: number;
  timeInRangePct: number;
  beatHodlPct: number;
  windows: number;
  /** The range finder grid for this pool: % of past weeks each range beat holding (rows: lower bound, cols: upper bound). */
  grid: { lowers: number[]; uppers: number[]; beat: (number | null)[][]; best: [number, number] };
}

export interface Board {
  scannedAt: number;
  holdDays: number;
  rows: BoardRow[];
  hero: HeroReplay | null;
  stats: { pools: number; rangesTested: number; windowsReplayed: number; positionsVerified: number };
}

let memo: { at: number; value: Board } | null = null;
let inflight: Promise<Board> | null = null;

export async function getBoard(): Promise<Board> {
  if (memo && Date.now() - memo.at < ttlMs()) return memo.value;
  if (!inflight) {
    inflight = scan()
      .then((value) => {
        memo = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
  }
  // Serve the last board while a fresh one is computed.
  if (memo) return memo.value;
  return inflight;
}

async function scan(): Promise<Board> {
  const pools = (await getTopOrcaPools(1)).filter((p) => p.tvlUsd >= MIN_TVL).slice(0, maxPools());
  const rows: BoardRow[] = [];
  const heroes: Array<{ row: BoardRow; hero: HeroReplay }> = [];
  let windowsReplayed = 0;

  let next = 0;
  const worker = async () => {
    while (next < pools.length) {
      const p = pools[next++];
      try {
        const r = await analyse(p.address);
        if (!r) continue;
        rows.push(r.row);
        windowsReplayed += r.windows;
        if (r.hero) heroes.push({ row: r.row, hero: r.hero });
      } catch (e) {
        console.error("board:", p.name, (e as Error).message);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (!rows.length) throw new Error("Could not analyse any pools right now");

  rows.sort((a, b) => (b.best?.beatHodlPct ?? 0) - (a.best?.beatHodlPct ?? 0) || b.volume24hUsd - a.volume24hUsd);

  // Hero: the busiest moving pair whose best range held up, so the replay shows a real win.
  heroes.sort((a, b) => (b.row.best?.beatHodlPct ?? 0) - (a.row.best?.beatHodlPct ?? 0) || b.row.volume24hUsd - a.row.volume24hUsd);
  const lively = heroes.filter((h) => h.hero.feeAprPct > 20 && h.hero.netVsHodlUsd > 0);
  const hero = (lively[0] ?? heroes[0])?.hero ?? null;

  return {
    scannedAt: Date.now(),
    holdDays: BOARD_HOLD_DAYS,
    rows,
    hero,
    stats: {
      pools: rows.length,
      rangesTested: rows.length * GRID_SIGMAS.length * GRID_SIGMAS.length,
      windowsReplayed,
      positionsVerified: rows.reduce((s, r) => s + (r.positions ?? 0), 0),
    },
  };
}

async function analyse(address: string): Promise<{ row: BoardRow; hero: HeroReplay | null; windows: number } | null> {
  const holdDays = BOARD_HOLD_DAYS;
  const b = await loadPoolBundle(address);
  const { candles } = fillHourlyGaps(b.candles);
  if (candles.length < (holdDays + 4) * 24) return null;

  const model = { feeRate: b.chain.feeRate, protocolFeeRate: b.chain.protocolFeeRate, segments: b.segments, mapPrice: b.chain.price };
  const movePct = (Math.exp(holdSigma(candles, holdDays)) - 1) * 100;
  const bal = suggestRanges(candles.slice(-30 * 24), holdDays)[1];
  const strat = { lowerPct: bal.lowerPct, upperPct: bal.upperPct, depositUsd: DEPOSIT };
  const n = candles.length;
  const last = runBacktest(candles, model, strat, n - holdDays * 24, n, false);
  const roll = rollingWindows(candles, model, strat, holdDays);
  if (!last || !roll) return null;
  const grid = rangeGrid(candles, model, DEPOSIT, holdDays);
  const top = robustBest(grid, "beat");

  const closes = candles.slice(-holdDays * 24).map((c) => c.c);
  const row: BoardRow = {
    address,
    pair: `${b.tokenA.symbol}/${b.tokenB.symbol}`,
    tokenA: { symbol: b.tokenA.symbol, image: b.tokenA.image },
    tokenB: { symbol: b.tokenB.symbol, image: b.tokenB.image },
    feePct: b.chain.feeRate * 100,
    tvlUsd: b.tvlUsd,
    volume24hUsd: b.volume24hUsd,
    movePct,
    stable: movePct < 4,
    lastWeek: {
      feeAprPct: last.feeAprPct,
      netVsHodlUsd: last.netVsHodlUsd,
      netVsHodlPct: last.netVsHodlPct,
      timeInRangePct: last.timeInRangePct,
    },
    // A trap: fees looked strong, yet the range still ended clearly behind holding (> $2 on $1,000).
    aprTrap: last.feeAprPct > 30 && last.netVsHodlUsd < -2,
    balanced: {
      lowerPct: bal.lowerPct,
      upperPct: bal.upperPct,
      beatHodlPct: roll.beatHodlPct,
      verdict: verdictFor(roll).verdict,
      windows: roll.windows,
    },
    best: top
      ? {
          lowerPct: top.cell.lowerPct,
          upperPct: top.cell.upperPct,
          beatHodlPct: top.cell.beatHodlPct,
          medianNetVsHodlPct: top.cell.medianNetVsHodlPct,
        }
      : null,
    positions: b.verification.positions?.count ?? null,
    spark: closes.filter((_, i) => i % 2 === 0).map((x) => Number(x.toPrecision(6))),
  };

  // Hero replay: the range finder's pick over the last week, hour by hour.
  let hero: HeroReplay | null = null;
  if (top && !row.stable) {
    const s = { lowerPct: top.cell.lowerPct, upperPct: top.cell.upperPct, depositUsd: DEPOSIT };
    const r = runBacktest(candles, model, s, n - holdDays * 24, n, true);
    if (r) {
      hero = {
        address,
        pair: row.pair,
        quote: b.tokenB.symbol,
        lowerPct: s.lowerPct,
        upperPct: s.upperPct,
        lower: r.lower,
        upper: r.upper,
        points: r.series
          .filter((_, i) => i % 2 === 0)
          .map((p) => ({
            t: p.t,
            price: Number(p.price.toPrecision(6)),
            feesUsd: Number(p.feesUsd.toFixed(2)),
            netVsHodlUsd: Number((p.lpUsd - p.hodlUsd).toFixed(2)),
            inRange: p.inRange,
          })),
        feesUsd: r.feesUsd,
        feeAprPct: r.feeAprPct,
        netVsHodlUsd: r.netVsHodlUsd,
        timeInRangePct: r.timeInRangePct,
        beatHodlPct: top.cell.beatHodlPct,
        windows: roll.windows,
        grid: {
          lowers: grid.lowers.map((x) => Number(x.toFixed(1))),
          uppers: grid.uppers.map((x) => Number(x.toFixed(1))),
          beat: grid.cells.map((r) => r.map((c) => (c ? Math.round(c.beatHodlPct) : null))),
          best: [top.cell.i, top.cell.j],
        },
      };
    }
  }
  return { row, hero, windows: roll.windows * (1 + GRID_SIGMAS.length * GRID_SIGMAS.length) };
}
