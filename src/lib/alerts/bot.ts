// RangeWise Alerts: Telegram commands, and the scheduled check that messages people when a position leaves its range.
import "server-only";
import { price as fmtPrice, shortAddr } from "../format";
import { isAddress } from "../http";
import { loadPositions, type OwnedPosition } from "../positions";
import { type AlertEvent, diffPositions, type PositionNow } from "./diff";
import { addWallet, getMemo, listChats, listWallets, MAX_WALLETS_PER_CHAT, removeWallet, setMemo, storeUsable } from "./store";
import { esc, sendMessage } from "./telegram";

const SITE = "https://rangewise-ebon.vercel.app";
const ICON = { in: "✅", edge: "⚠️", out: "🔴" } as const;
const LABEL = { in: "in range", edge: "near the edge", out: "out of range, earning nothing" } as const;

const live = (ps: OwnedPosition[]): PositionNow[] =>
  ps.filter((p) => !p.empty).map(({ positionMint, whirlpool, pair, status, price, lower, upper }) => ({ positionMint, whirlpool, pair, status, price, lower, upper }));

/** Public RPCs drop the odd request: one retry before giving up. */
async function readPositions(wallet: string, market = true): Promise<OwnedPosition[]> {
  try {
    return await loadPositions(wallet, "mainnet", { market });
  } catch {
    await new Promise((r) => setTimeout(r, 800));
    return loadPositions(wallet, "mainnet", { market });
  }
}

const walletLink = (wallet: string) => `<a href="${SITE}/positions?owner=${wallet}">${esc(shortAddr(wallet))}</a>`;

function summary(wallet: string, ps: PositionNow[]): string {
  if (!ps.length) return `${walletLink(wallet)}: no open Orca positions right now. I'll keep an eye on it.`;
  const lines = ps.map((p) => `${ICON[p.status]} <b>${esc(p.pair)}</b> ${LABEL[p.status]}`);
  return `${walletLink(wallet)}: ${ps.length} open position${ps.length > 1 ? "s" : ""}\n${lines.join("\n")}`;
}

const HELP = [
  "<b>RangeWise Alerts</b> messages you when an Orca LP position leaves its range, gets close to the edge, or comes back.",
  "",
  "/watch <code>wallet</code>: start watching a wallet",
  "/check: status of every watched position now",
  "/list: wallets you're watching",
  "/stop <code>wallet</code>: stop one (or /stop for all)",
  "",
  `Read-only: no keys, no signatures, only public Solana data. Checked about every 10 minutes. Plan ranges at ${SITE}`,
].join("\n");

async function watch(chat: number, wallet: string) {
  if (!isAddress(wallet)) return sendMessage(chat, "That doesn't look like a Solana wallet address. Try: /watch <code>YourWalletAddress</code>");
  const watched = await listWallets(chat);
  if (!watched.includes(wallet) && watched.length >= MAX_WALLETS_PER_CHAT)
    return sendMessage(chat, `You're already watching ${MAX_WALLETS_PER_CHAT} wallets. /stop one first.`);
  // Read first, so a failed read never leaves a half-added wallet.
  const positions = live(await readPositions(wallet));
  const res = await addWallet(chat, wallet);
  if (res === "full") return sendMessage(chat, `You're already watching ${MAX_WALLETS_PER_CHAT} wallets. /stop one first.`);
  await setMemo(chat, wallet, diffPositions(null, positions).memo);
  const head = res === "exists" ? "Already watching this wallet." : "🔔 Watching. You'll get a message when a position leaves its range.";
  return sendMessage(chat, `${head}\n\n${summary(wallet, positions)}`);
}

async function check(chat: number) {
  const wallets = await listWallets(chat);
  if (!wallets.length) return sendMessage(chat, "You're not watching any wallet yet. Send /watch <code>wallet</code>.");
  const parts = await Promise.all(
    wallets.map(async (w) => {
      const positions = live(await readPositions(w));
      await setMemo(chat, w, diffPositions(await getMemo(chat, w), positions).memo);
      return summary(w, positions);
    }),
  );
  return sendMessage(chat, parts.join("\n\n"));
}

export async function handleCommand(chat: number, text: string) {
  const [rawCmd, arg = ""] = text.trim().split(/\s+/, 2);
  const cmd = rawCmd.toLowerCase().replace(/@\w+$/, "");
  if (!storeUsable() && !(cmd === "/start" && !arg)) return sendMessage(chat, "Alerts are being set up. Please try again in a little while.");
  try {
    switch (cmd) {
      case "/start":
        // Deep link from the site: t.me/<bot>?start=<wallet>
        return isAddress(arg) ? await watch(chat, arg) : await sendMessage(chat, HELP);
      case "/watch":
        return await watch(chat, arg);
      case "/check":
        return await check(chat);
      case "/list": {
        const wallets = await listWallets(chat);
        return await sendMessage(chat, wallets.length ? `Watching:\n${wallets.map(walletLink).join("\n")}` : "Not watching any wallet yet.");
      }
      case "/stop": {
        const wallets = arg ? [arg] : await listWallets(chat);
        const removed = (await Promise.all(wallets.map((w) => removeWallet(chat, w)))).filter(Boolean).length;
        return await sendMessage(chat, removed ? `Stopped watching ${removed} wallet${removed > 1 ? "s" : ""}.` : "Nothing to stop.");
      }
      default:
        if (isAddress(rawCmd)) return await watch(chat, rawCmd); // a bare pasted address
        return await sendMessage(chat, HELP);
    }
  } catch (e) {
    console.error("bot:", cmd, (e as Error).message);
    return sendMessage(chat, "Something went wrong reading Solana. Please try again in a minute.").catch(() => {});
  }
}

function alertText(wallet: string, { kind, position: p }: AlertEvent): string {
  const head = {
    out: `🔴 <b>${esc(p.pair)}</b> is out of range and earning no fees.`,
    edge: `⚠️ <b>${esc(p.pair)}</b> is near the edge of its range.`,
    back: `✅ <b>${esc(p.pair)}</b> is back in range and earning fees again.`,
  }[kind];
  const action =
    kind === "back"
      ? ""
      : `\n👉 <a href="${SITE}/pool/${p.whirlpool}">Re-plan this pool at today's price</a> (range finder suggests a new range)`;
  return `${head}\nRange ${fmtPrice(p.lower)} – ${fmtPrice(p.upper)} · price now ${fmtPrice(p.price)}\nWallet ${walletLink(wallet)}${action}`;
}

/** One pass over every watched wallet. Each wallet is read once, however many chats watch it. */
export async function runAlerts() {
  if (!storeUsable()) return { chats: 0, wallets: 0, sent: 0, failed: 0, error: "store not configured" };
  const chats = await listChats();
  const cache = new Map<string, Promise<PositionNow[]>>();
  const read = (w: string) => {
    if (!cache.has(w)) cache.set(w, readPositions(w, false).then(live));
    return cache.get(w)!;
  };
  let wallets = 0;
  let sent = 0;
  let failed = 0;
  for (const chat of chats) {
    for (const w of await listWallets(chat)) {
      wallets++;
      try {
        const prev = await getMemo(chat, w);
        const { events, memo } = diffPositions(prev, await read(w));
        for (const ev of events) {
          await sendMessage(chat, alertText(w, ev));
          sent++;
        }
        await setMemo(chat, w, memo);
      } catch (e) {
        failed++;
        console.error("alerts:", chat, w, (e as Error).message);
      }
    }
  }
  return { chats: chats.length, wallets, sent, failed };
}
