// Telegram webhook for RangeWise Alerts.
import { connection } from "next/server";
import { handleCommand } from "@/lib/alerts/bot";
import { botConfigured, webhookSecret } from "@/lib/alerts/telegram";

export const maxDuration = 60;

export async function POST(req: Request) {
  await connection();
  // Telegram sends back the secret given at setWebhook; anything else is not Telegram.
  if (botConfigured() && req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret()) {
    return new Response("forbidden", { status: 403 });
  }
  const update = (await req.json().catch(() => null)) as { message?: { chat?: { id?: number; type?: string }; text?: string } } | null;
  const chat = update?.message?.chat;
  const text = update?.message?.text;
  // Private chats only; always answer 200 so Telegram doesn't retry.
  if (chat?.id && chat.type === "private" && text) await handleCommand(chat.id, text);
  return Response.json({ ok: true });
}
