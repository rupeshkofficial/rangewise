import { Suspense } from "react";
import Planner from "@/components/Planner";

export default function PoolPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 text-ink-2">Loading pool…</div>}>
      <Planner />
    </Suspense>
  );
}
