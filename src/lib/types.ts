// Client-side mirror of the API payloads (kept free of server-only imports).
export interface TokenMeta {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  image: string | null;
}

export interface TokenRisk {
  address: string;
  gtScore: number | null;
  holders: number | null;
  topTenHolderPct: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: string | null;
}

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  volumeUsd: number;
  usdA: number;
}

export interface PoolBundle {
  address: string;
  name: string;
  tvlUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  tokenA: TokenMeta;
  tokenB: TokenMeta;
  chain: {
    feeRate: number;
    protocolFeeRate: number;
    tickSpacing: number;
    tickCurrentIndex: number;
    price: number;
    activeLiquidity: number;
  };
  verification: {
    coingeckoPrice: number;
    coingeckoPriceTime: number;
    chainPrice: number;
    priceDiffPct: number;
    mapAmountA: number;
    mapAmountB: number;
    vaultA: number;
    vaultB: number;
    tickArraysLoaded: number;
    initializedTicks: number;
    mapComplete: boolean;
    positions: { count: number; amountA: number; amountB: number } | null;
  };
  segments: Array<{ price: number; liquidity: number }>;
  candles: Candle[];
  risk: { tokenA: TokenRisk | null; tokenB: TokenRisk | null };
  fetchedAt: number;
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  tvlUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  base: TokenMeta | null;
  quote: TokenMeta | null;
  simulatable?: boolean;
}
