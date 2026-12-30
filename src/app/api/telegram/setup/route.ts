// Points the bot's webhook at this site and sets its command menu. Safe to call any time: the target is fixed.
import { connection } from "next/server";
import { storageEnvNames, storeConfigured, storePing } from "@/lib/alerts/store";
import { botConfigured, telegram, webhookSecret } from "@/lib/alerts/telegram";

const WEBHOOK = "https://rangewise-ebon.vercel.app/api/telegram";

export async function GET() {
  await connection();
  if (!botConfigured()) return Response.json({ ok: false, error: "TELEGRAM_BOT_TOKEN is not set" }, { status: 503 });
  try {
    await telegram("setWebhook", { url: WEBHOOK, secret_token: webhookSecret(), allowed_updates: ["message"], drop_pending_updates: true });
    await telegram("setMyCommands", {
      commands: [
        { command: "watch", description: "Watch a wallet's Orca positions" },
        { command: "check", description: "Status of watched positions now" },
        { command: "list", description: "Wallets you're watching" },
        { command: "stop", description: "Stop watching (one wallet or all)" },
      ],
    });
    const info = await telegram<{ url: string; pending_update_count: number; last_error_message?: string }>("getWebhookInfo", {});
    return Response.json({ ok: true, webhook: info.url, store: storeConfigured() ? await storePing() : "MISSING: connect a Redis database", storageEnv: storageEnvNames() });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
}
