import type { TokenMeta } from "@/lib/types";

function TokenIcon({ t, size }: { t: Pick<TokenMeta, "symbol" | "image"> | null; size: number }) {
  if (t?.image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={t.image} alt="" width={size} height={size} className="rounded-full bg-surface-2 ring-2 ring-surface-1" />;
  return (
    <span
      style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-full bg-surface-2 text-[9px] text-ink-2 ring-2 ring-surface-1"
    >
      {t?.symbol?.slice(0, 3) ?? "?"}
    </span>
  );
}

type Tok = Pick<TokenMeta, "symbol" | "image"> | null;

export default function TokenPair({ a, b, size = 24 }: { a: Tok; b: Tok; size?: number }) {
  return (
    <span className="flex shrink-0 items-center">
      <TokenIcon t={a} size={size} />
      <span style={{ marginLeft: -size / 3 }}>
        <TokenIcon t={b} size={size} />
      </span>
    </span>
  );
}
