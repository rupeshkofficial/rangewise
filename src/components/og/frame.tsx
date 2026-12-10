// Shared frame for link-preview images (rendered by next/og, so: inline styles, flexbox only).
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Geist (SIL OFL), read once per server instance. next/og ships only the regular weight.
const fontFiles = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
  readFile(join(process.cwd(), "assets/fonts/Geist-SemiBold.ttf")),
]);

export async function ogFonts() {
  const [regular, semibold] = await fontFiles;
  return [
    { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Geist", data: semibold, weight: 600 as const, style: "normal" as const },
  ];
}

export const OG_SIZE = { width: 1200, height: 630 };
export const OG = {
  bg: "#0b0d12",
  surface: "#12151c",
  line: "#232838",
  ink: "#e8eaf0",
  ink2: "#9aa3b2",
  ink3: "#6b7385",
  accent: "#338ced",
  good: "#0aac23",
  warning: "#fbb315",
  critical: "#dc3c3d",
};

function Logo() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24">
      <rect x="2" y="7" width="20" height="10" rx="3" fill={OG.accent} opacity="0.18" />
      <path d="M2 15 L7 11 L11 13 L16 8 L22 10" fill="none" stroke={OG.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Frame({ children, footer }: { children: React.ReactNode; footer: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: OG.bg,
        color: OG.ink,
        padding: "48px 64px 44px",
        fontFamily: "Geist",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}>
        <Logo />
        RangeWise
        <span style={{ marginLeft: 10, fontSize: 22, fontWeight: 400, color: OG.ink3 }}>LP range planner for Orca Whirlpools</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: OG.ink3 }}>
        <span>{footer}</span>
        <span>rangewise-ebon.vercel.app</span>
      </div>
    </div>
  );
}
