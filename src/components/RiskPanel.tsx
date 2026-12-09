import type { RiskFlag } from "@/lib/backtest";

const STYLE = {
  danger: { icon: "✕", label: "High", color: "var(--critical)" },
  warn: { icon: "!", label: "Watch", color: "var(--warning)" },
  info: { icon: "i", label: "Note", color: "var(--text-secondary)" },
} as const;

export default function RiskPanel({ flags }: { flags: RiskFlag[] }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4">
      <h2 className="font-medium">Risk check</h2>
      <p className="mt-0.5 text-xs text-ink-2">From the replay, the pool&apos;s CoinGecko data and token security data.</p>
      {flags.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <span className="flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold text-bg" style={{ background: "var(--good)" }}>✓</span>
          No red flags for this pool and range.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {flags.map((f) => {
            const s = STYLE[f.level];
            return (
              <li key={f.title} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-bg"
                  style={{ background: s.color }}
                  aria-label={s.label}
                >
                  {s.icon}
                </span>
                <div>
                  <div className="text-sm font-medium">
                    {f.title} <span className="ml-1 text-xs font-normal text-ink-3">{s.label}</span>
                  </div>
                  <div className="text-sm text-ink-2">{f.detail}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
