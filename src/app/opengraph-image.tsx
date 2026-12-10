import { ImageResponse } from "next/og";
import { Frame, OG, OG_SIZE, ogFonts } from "@/components/og/frame";

export const alt = "RangeWise: know what an Orca LP range would have earned and lost before you deposit";
export const size = OG_SIZE;
export const contentType = "image/png";

// A stylised LP-vs-holding chart: the range band, a price path, and where it left the range.
const PATH = "M0 150 L60 140 L120 155 L180 120 L240 132 L300 100 L360 118 L420 90 L480 70 L540 40 L600 22";

export default async function Image() {
  return new ImageResponse(
    (
      <Frame footer="Data provided by CoinGecko · liquidity read from Solana">
        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 62, fontWeight: 600, lineHeight: 1.08, letterSpacing: -1.5 }}>
              Know what a range would have earned and lost
            </div>
            <div style={{ fontSize: 62, fontWeight: 600, lineHeight: 1.08, letterSpacing: -1.5, color: OG.ink2 }}>before you deposit.</div>
            <div style={{ marginTop: 26, fontSize: 26, color: OG.ink2, lineHeight: 1.4 }}>
              Fees, impermanent loss and time out of range, replayed across every past week.
            </div>
          </div>
          <div style={{ display: "flex", width: 420, height: 300, borderRadius: 24, background: OG.surface, border: `1px solid ${OG.line}`, padding: 24 }}>
            <svg width="372" height="252" viewBox="0 0 600 200" preserveAspectRatio="none">
              <rect x="0" y="70" width="600" height="80" fill={OG.accent} opacity="0.16" />
              <line x1="0" y1="70" x2="600" y2="70" stroke={OG.accent} strokeWidth="2" />
              <line x1="0" y1="150" x2="600" y2="150" stroke={OG.accent} strokeWidth="2" />
              <path d={PATH} fill="none" stroke={OG.ink} strokeWidth="4" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </Frame>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
