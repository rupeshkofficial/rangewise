import type { Metadata } from "next";
import { Suspense } from "react";
import { isAddress } from "@/lib/http";
import { getPoolTitle } from "@/lib/poolSnapshot";
import Planner from "@/components/Planner";

export async function generateMetadata({ params }: PageProps<"/pool/[address]">): Promise<Metadata> {
  const { address } = await params;
  const pair = isAddress(address) ? await getPoolTitle(address) : null;
  const title = pair ? `${pair} on Orca: plan your LP range · RangeWise` : "Plan an Orca LP range · RangeWise";
  const description = pair
    ? `Replay ${pair} ranges on real CoinGecko data and Solana on-chain liquidity: fees, impermanent loss, time in range and a verdict.`
    : "Replay Orca LP ranges on real CoinGecko data and Solana on-chain liquidity.";
  return {
    title,
    description,
    openGraph: { title, description, siteName: "RangeWise", type: "website" },
    twitter: { card: "summary_large_image", title, description, creator: "@rupeshk_kr" },
  };
}

export default function PoolPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 text-ink-2">Loading pool…</div>}>
      <Planner />
    </Suspense>
  );
}
