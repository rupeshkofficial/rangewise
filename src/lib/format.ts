export function usd(n: number, opts: { compact?: boolean; sign?: boolean } = {}): string {
  if (!Number.isFinite(n)) return "–";
  const abs = Math.abs(n);
  const compact = opts.compact && abs >= 10_000;
  const s = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : abs >= 100 ? 0 : 2,
    minimumFractionDigits: compact ? 0 : abs >= 100 ? 0 : 2,
  }).format(abs);
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return sign + s;
}

export function pct(n: number, digits = 1, sign = false): string {
  if (!Number.isFinite(n)) return "–";
  const s = Math.abs(n).toFixed(digits) + "%";
  return n < 0 ? "−" + s : sign && n > 0 ? "+" + s : s;
}

/** Price with enough significant digits for both 60.12 and 0.0000231. */
export function price(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "–";
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

/** Short price for chart axes: 36M, 12.5K, 59.5, 0.00231. */
export function priceAxis(n: number): string {
  if (!Number.isFinite(n)) return "–";
  if (Math.abs(n) >= 10_000)
    return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
  if (n === 0) return "0";
  return price(n);
}

export function num(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "–";
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function shortAddr(a: string): string {
  return a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

export function dateShort(unix: number): string {
  return new Date(unix * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dateTime(unix: number): string {
  return new Date(unix * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
