// CoinGecko attribution, placed next to the data it covers (per the CoinGecko attribution guide).
export const COINGECKO_URL = "https://www.coingecko.com/en/api?utm_source=rangewise&utm_medium=referral";

export function CoinGeckoLink() {
  return (
    <a href={COINGECKO_URL} target="_blank" rel="noreferrer" className="text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink">
      CoinGecko
    </a>
  );
}

/** One-line source note: "Data provided by CoinGecko" plus an optional note on what else feeds the figure. */
export function Source({ what = "Data provided by", extra, className = "" }: { what?: string; extra?: React.ReactNode; className?: string }) {
  return (
    <p className={`text-xs text-ink-3 ${className}`}>
      {what} <CoinGeckoLink />
      {extra}
    </p>
  );
}
