"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SeriesPoint } from "@/lib/backtest";
import { dateShort, dateTime, pct, price as fmtPrice, priceAxis, usd } from "@/lib/format";

const C = {
  grid: "#1f2430",
  axis: "#6b7385",
  ink: "#e8eaf0",
  ink2: "#9aa3b2",
  lp: "#338ced",
  hodl: "#e76624",
  pos: "#338ced",
  neg: "#eb6263",
  surface: "#12151c",
};

/** Round tick values (1, 2, 2.5, 5 × 10^n steps) covering [lo, hi]. */
function niceTicks(lo: number, hi: number, count = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= hi + step * 0.5; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: C.grid },
};

function TipBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs shadow-xl">{children}</div>
  );
}

function Row({ k, v, swatch }: { k: string; v: string; swatch?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="flex items-center gap-1.5 text-ink-2">
        {swatch && <span className="inline-block h-0.5 w-3 rounded" style={{ background: swatch }} />}
        {k}
      </span>
      <span className="tabular text-ink">{v}</span>
    </div>
  );
}

/** Price path with the range band shaded. */
export function PriceRangeChart({ series, quoteSymbol }: { series: SeriesPoint[]; quoteSymbol: string }) {
  if (!series.length) return null;
  const lower = series[0].lower;
  const upper = series[0].upper;
  const prices = series.map((s) => s.price);
  const min = Math.min(lower, ...prices);
  const max = Math.max(upper, ...prices);
  const pad = (max - min) * 0.06;
  const ticks = niceTicks(Math.max(0, min - pad), max + pad);
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...axisProps} tickFormatter={dateShort} minTickGap={40} />
        <YAxis
          {...axisProps}
          domain={[ticks[0], ticks[ticks.length - 1]]}
          ticks={ticks}
          tickFormatter={(v) => priceAxis(v)}
          width={64}
        />
        <ReferenceArea y1={lower} y2={upper} fill={C.lp} fillOpacity={0.1} stroke="none" ifOverflow="extendDomain" />
        <ReferenceLine y={upper} stroke={C.lp} strokeOpacity={0.7} label={{ value: `Upper ${fmtPrice(upper)}`, fill: C.ink2, fontSize: 11, position: "insideTopRight" }} />
        <ReferenceLine y={lower} stroke={C.lp} strokeOpacity={0.7} label={{ value: `Lower ${fmtPrice(lower)}`, fill: C.ink2, fontSize: 11, position: "insideBottomRight" }} />
        <Tooltip
          cursor={{ stroke: C.axis, strokeWidth: 1 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as SeriesPoint;
            return (
              <TipBox>
                <div className="mb-1 text-ink-2">{dateTime(p.t)}</div>
                <Row k="Price" v={`${fmtPrice(p.price)} ${quoteSymbol}`} />
                <Row k="Status" v={p.inRange ? "✓ In range, earning" : "✕ Out of range"} />
              </TipBox>
            );
          }}
        />
        <Line type="monotone" dataKey="price" stroke={C.ink} strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** LP value (incl. fees) vs simply holding the deposited tokens. */
export function ValueChart({ series }: { series: SeriesPoint[] }) {
  if (!series.length) return null;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...axisProps} tickFormatter={dateShort} minTickGap={40} />
        <YAxis
          {...axisProps}
          domain={["auto", "auto"]}
          tickFormatter={(v) => usd(v, { compact: true })}
          width={64}
          ticks={(() => {
            const vals = series.flatMap((s) => [s.lpUsd, s.hodlUsd]);
            const lo = Math.min(...vals);
            const hi = Math.max(...vals);
            return niceTicks(lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.05, 4);
          })()}
        />
        <Legend
          verticalAlign="top"
          height={28}
          iconType="plainline"
          formatter={(v) => <span style={{ color: C.ink2, fontSize: 12 }}>{v}</span>}
        />
        <Tooltip
          cursor={{ stroke: C.axis, strokeWidth: 1 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as SeriesPoint;
            return (
              <TipBox>
                <div className="mb-1 text-ink-2">{dateTime(p.t)}</div>
                <Row k="LP position + fees" v={usd(p.lpUsd)} swatch={C.lp} />
                <Row k="Just holding" v={usd(p.hodlUsd)} swatch={C.hodl} />
                <Row k="Fees so far" v={usd(p.feesUsd)} />
                <Row k="LP vs holding" v={usd(p.lpUsd - p.hodlUsd, { sign: true })} />
              </TipBox>
            );
          }}
        />
        <Line name="LP position + fees" type="monotone" dataKey="lpUsd" stroke={C.lp} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line name="Just holding" type="monotone" dataKey="hodlUsd" stroke={C.hodl} strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Bar with a 4px rounded data end and a square baseline, for positive and negative values. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DataEndBar(props: any) {
  const { x, y, width, height, fill, payload } = props as {
    x: number;
    y: number;
    width: number;
    height: number;
    fill: string;
    payload: { netVsHodlPct: number };
  };
  const top = Math.min(y, y + height);
  const h = Math.abs(height);
  if (!h || !width) return null;
  const r = Math.min(4, h, width / 2);
  const up = payload.netVsHodlPct >= 0;
  const d = up
    ? `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top + r} V${top + h} Z`
    : `M${x},${top} V${top + h - r} Q${x},${top + h} ${x + r},${top + h} H${x + width - r} Q${x + width},${top + h} ${x + width},${top + h - r} V${top} Z`;
  return <path d={d} fill={fill} />;
}

/** One bar per past window: did the range beat holding? */
export function RollingChart({
  results,
  holdDays,
}: {
  results: Array<{ t: number; netVsHodlPct: number; timeInRangePct: number }>;
  holdDays: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={results} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...axisProps} tickFormatter={dateShort} minTickGap={30} />
        <YAxis {...axisProps} tickFormatter={(v) => pct(v, 0)} width={48} />
        <ReferenceLine y={0} stroke={C.axis} />
        <Tooltip
          cursor={{ fill: "#ffffff08" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { t: number; netVsHodlPct: number; timeInRangePct: number };
            return (
              <TipBox>
                <div className="mb-1 text-ink-2">
                  Opened {dateShort(p.t)}, held {holdDays} days
                </div>
                <Row k={p.netVsHodlPct >= 0 ? "▲ Beat holding by" : "▼ Lost to holding by"} v={pct(Math.abs(p.netVsHodlPct), 2)} />
                <Row k="Time in range" v={pct(p.timeInRangePct, 0)} />
              </TipBox>
            );
          }}
        />
        <Bar dataKey="netVsHodlPct" maxBarSize={24} isAnimationActive={false} shape={DataEndBar}>
          {results.map((r) => (
            <Cell key={r.t} fill={r.netVsHodlPct >= 0 ? C.pos : C.neg} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Active on-chain liquidity around the current price, with the planned range overlaid. */
export function LiquidityDepthChart({
  segments,
  current,
  lower,
  upper,
}: {
  segments: Array<{ price: number; liquidity: number }>;
  current: number;
  lower: number;
  upper: number;
}) {
  const lo = Math.min(lower, current) * 0.85;
  const hi = Math.max(upper, current) * 1.15;
  // Sample the step function on an even grid so the area reads as a profile.
  const N = 120;
  const pts: Array<{ price: number; liquidity: number }> = [];
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const p = lo + ((hi - lo) * i) / N;
    while (j + 1 < segments.length && segments[j + 1].price <= p) j++;
    pts.push({ price: p, liquidity: segments[j] && segments[j].price <= p ? segments[j].liquidity : 0 });
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={pts} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis
          dataKey="price"
          type="number"
          domain={[lo, hi]}
          {...axisProps}
          ticks={niceTicks(lo, hi, 6).filter((t) => t >= lo && t <= hi)}
          tickFormatter={(v) => priceAxis(v)}
        />
        <YAxis {...axisProps} tick={false} width={8} />
        <ReferenceArea x1={lower} x2={upper} fill={C.lp} fillOpacity={0.1} stroke="none" />
        <ReferenceLine x={current} stroke={C.ink} label={{ value: "Price now", fill: C.ink2, fontSize: 11, position: "insideTopRight" }} />
        <Tooltip
          cursor={{ stroke: C.axis, strokeWidth: 1 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { price: number; liquidity: number };
            return (
              <TipBox>
                <Row k="Price" v={fmtPrice(p.price)} />
                <Row k="Active liquidity (L)" v={p.liquidity.toExponential(2)} />
                <Row k="In your range" v={p.price >= lower && p.price <= upper ? "Yes" : "No"} />
              </TipBox>
            );
          }}
        />
        <Area type="stepAfter" dataKey="liquidity" stroke={C.ink2} strokeWidth={1.5} fill={C.ink2} fillOpacity={0.12} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
