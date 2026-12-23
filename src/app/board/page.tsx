import type { Metadata } from "next";
import BoardTable from "@/components/board/BoardTable";
import { BoardSource, BoardStats } from "@/components/board/Widgets";

export const metadata: Metadata = {
  title: "Range Board · RangeWise",
  description: "Every top Orca pool, replayed on live CoinGecko data: where providing liquidity beat holding, and where it didn't.",
};

export default function BoardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-12">
      <p className="eyebrow !text-accent">Range Board</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-[-0.035em] md:text-5xl">Where LPing is working today.</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        RangeWise replays 100 ranges on every top Orca pool across every past week, then ranks them by how often the best range beat simply
        holding. Click any pool to open its plan.
      </p>
      <div className="mt-8">
        <BoardStats />
      </div>
      <div className="mt-6">
        <BoardTable />
      </div>
      <BoardSource className="mt-3" />
    </div>
  );
}
