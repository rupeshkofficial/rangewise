import type { Metadata } from "next";
import PositionsView from "@/components/PositionsView";

export const metadata: Metadata = {
  title: "My positions · RangeWise",
  description: "See every Orca Whirlpool position in a wallet: in range or not, what it holds now, and whether that range has beaten holding.",
};

export default function PositionsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-12">
      <p className="eyebrow !text-accent">My positions</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-[-0.035em] md:text-5xl">How are your positions doing?</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Every Orca position in a wallet, read live from Solana: whether it&apos;s earning, what it holds now, and a one-click replay of its
        range on real market history.
      </p>
      <div className="mt-8">
        <PositionsView />
      </div>
    </div>
  );
}
