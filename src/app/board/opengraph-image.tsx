import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { Frame, OG, OG_SIZE, ogFonts } from "@/components/og/frame";
import { getBoard, type Board } from "@/lib/board";
import { pct } from "@/lib/format";

export const alt = "RangeWise Range Board: where providing liquidity on Orca beat just holding this week";
export const size = OG_SIZE;
export const contentType = "image/png";

// Link-preview crawlers give up after a few seconds; a cold board scan can take longer.
const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

function Row({ pair, beat, apr }: { pair: string; beat: number; apr: number }) {
  const color = beat >= 60 ? OG.good : beat >= 40 ? OG.warning : OG.critical;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "10px 22px", borderRadius: 14, background: OG.surface, border: `1px solid ${OG.line}` }}>
      <div style={{ display: "flex", flex: 1, fontSize: 28, fontWeight: 600 }}>{pair}</div>
      <div style={{ display: "flex", fontSize: 22, color: OG.ink2 }}>{`${pct(apr, 0)} fee APR`}</div>
      <div style={{ display: "flex", width: 300, justifyContent: "flex-end", whiteSpace: "nowrap", fontSize: 26, fontWeight: 600, color }}>{`beat holding ${pct(beat, 0)}`}</div>
    </div>
  );
}

function Card({ b }: { b: Board }) {
  const rows = b.rows
    .filter((r) => !r.stable && r.best)
    .sort((x, y) => (y.best?.beatHodlPct ?? 0) - (x.best?.beatHodlPct ?? 0))
    .slice(0, 4);
  return (
    <Frame footer={`Data provided by CoinGecko · ${b.stats.windowsReplayed.toLocaleString("en-US")} past weeks replayed · not financial advice`}>
      <div style={{ display: "flex", marginTop: 18, fontSize: 46, fontWeight: 600, letterSpacing: -1.5 }}>Where LPing is working today</div>
      <div style={{ display: "flex", marginTop: 4, fontSize: 24, color: OG.ink2 }}>
        {`${b.stats.pools} top Orca pools · ${b.stats.rangesTested.toLocaleString("en-US")} ranges tested · best range per pool, ${b.holdDays}-day hold`}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 18 }}>
        {rows.map((r) => (
          <Row key={r.address} pair={r.pair} beat={r.best!.beatHodlPct} apr={r.lastWeek.feeAprPct} />
        ))}
      </div>
    </Frame>
  );
}

function Fallback() {
  return (
    <Frame footer="Data provided by CoinGecko · liquidity read from Solana">
      <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: 56, fontWeight: 600, letterSpacing: -1 }}>
        Every top Orca pool, replayed: where LPing beat holding.
      </div>
    </Frame>
  );
}

export default async function Image() {
  await connection();
  const board = await withTimeout(getBoard(), 6000).catch(() => null);
  const ok = board && board.rows.some((r) => !r.stable && r.best);
  return new ImageResponse(ok ? <Card b={board} /> : <Fallback />, { ...size, fonts: await ogFonts() });
}
