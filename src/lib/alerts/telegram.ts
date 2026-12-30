// Minimal Telegram Bot API client. The token stays server-side; without it (local dev) messages are logged.
import "server-only";
import { createHash } from "node:crypto";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
export const BOT_USERNAME = "rualgbot";

export const botConfigured = () => !!TOKEN;

/** Webhook secret derived from the token, so there is no second value to manage. */
export const webhookSecret = () => (TOKEN ? createHash("sha256").update(`rangewise-webhook:${TOKEN}`).digest("hex").slice(0, 48) : null);

export async function telegram<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  if (!TOKEN) {
    console.log(`[telegram:${method}]`, JSON.stringify(body));
    return { ok: true } as T;
  }
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const j = (await r.json()) as { ok: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description ?? r.status}`);
  return j.result as T;
}

export const sendMessage = (chat: number, html: string) =>
  telegram("sendMessage", { chat_id: chat, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } });

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
