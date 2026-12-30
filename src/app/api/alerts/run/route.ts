// Scheduled check (called by a GitHub Actions cron). Public, but runs at most once every 4 minutes,
// and only ever messages people about their own watched positions.
import { connection } from "next/server";
import { runAlerts } from "@/lib/alerts/bot";
import { storeUsable, takeLock } from "@/lib/alerts/store";

export const maxDuration = 300;

export async function GET() {
  await connection();
  if (!storeUsable()) return Response.json({ ok: false, error: "store not configured" });
  if (!(await takeLock(240))) return Response.json({ ok: true, skipped: "ran recently" });
  const started = Date.now();
  const result = await runAlerts();
  return Response.json({ ok: true, ...result, ms: Date.now() - started });
}
