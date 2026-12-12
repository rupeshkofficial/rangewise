import { ImageResponse } from "next/og";
import { Frame, OG, OG_SIZE, ogFonts } from "@/components/og/frame";
import { pct, usd } from "@/lib/format";
import { isAddress } from "@/lib/http";
import { getPoolSnapshot, SNAPSHOT_HOLD_DAYS, type PoolSnapshot } from "@/lib/poolSnapshot";

export const alt = "RangeWise verdict for this Orca pool";
export const size = OG_SIZE;
export const contentType = "image/png";

const VERDICT = {
  good: { label: "Looks reasonable", color: OG.good },
  caution: { label: "Use caution", color: OG.warning },
  high: { label: "High risk", color: OG.critical },
} as const;

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "18px 24px", borderRadius: 18, background: OG.surface, border: `1px solid ${OG.line}` }}>
      <div style={{ fontSize: 22, color: OG.ink2 }}>{k}</div>
      <div style={{ marginTop: 2, fontSize: 38, fontWeight: 600 }}>{v}</div>
      {sub && <div style={{ marginTop: 2, fontSize: 21, color: OG.ink2 }}>{sub}</div>}
    </div>
  );
}

function Card({ s }: { s: PoolSnapshot }) {
  const v = VERDICT[s.verdict];
  return (
    <Frame footer="Data provided by CoinGecko · liquidity read from Solana · not financial advice">
      <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 22 }}>
        <div style={{ fontSize: 64, fontWeight: 600, letterSpacing: -2 }}>{s.pair}</div>
        <div style={{ fontSize: 24, color: OG.ink2 }}>
          {`Orca · ${pct(s.feePct, 2)} fee · ${usd(s.tvlUsd, { compact: true })} liquidity · ${usd(s.volume24hUsd, { compact: true })} 24h volume`}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 20,
          marginTop: 16,
          padding: "16px 24px",
          borderRadius: 20,
          background: OG.surface,
          border: `1px solid ${OG.line}`,
          borderLeft: `8px solid ${v.color}`,
        }}
      >
        <div style={{ width: 26, height: 26, borderRadius: 13, background: v.color }} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 32, fontWeight: 600 }}>{v.label}</div>
          <div style={{ fontSize: 24, color: OG.ink2 }}>{`Balanced range, ${SNAPSHOT_HOLD_DAYS}-day hold: ${s.headline.replace(/\.$/, "")}`}</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 20, marginTop: 16, marginBottom: 20 }}>
        {s.balanced && (
          <Stat
            k="Balanced range"
            v={`${pct(s.balanced.lowerPct, 1)} / ${pct(s.balanced.upperPct, 1, true)}`}
            sub={`beat holding in ${pct(s.balanced.beatHodlPct, 0)} of windows`}
          />
        )}
        {s.best && (
          <Stat
            k={s.best.beatHodlPct >= 50 ? "Range finder's most robust" : "Range finder's best"}
            v={`${pct(s.best.lowerPct, 1)} / ${pct(s.best.upperPct, 1, true)}`}
            sub={
              s.best.beatHodlPct >= 50
                ? `beat holding in ${pct(s.best.beatHodlPct, 0)} · typical ${pct(s.best.medianNetVsHodlPct, 2, true)}`
                : `only ${pct(s.best.beatHodlPct, 0)} of windows: holding usually won`
            }
          />
        )}
      </div>
    </Frame>
  );
}

function Fallback() {
  return (
    <Frame footer="Data provided by CoinGecko · liquidity read from Solana">
      <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: 56, fontWeight: 600, letterSpacing: -1 }}>
        Replay any Orca range on real data before you deposit.
      </div>
    </Frame>
  );
}

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let snapshot: PoolSnapshot | null = null;
  if (isAddress(address)) {
    try {
      snapshot = await getPoolSnapshot(address);
    } catch {
      snapshot = null;
    }
  }
  return new ImageResponse(snapshot ? <Card s={snapshot} /> : <Fallback />, { ...size, fonts: await ogFonts() });
}
