// Who watches which wallet, and each position's last known status.
// Upstash Redis over its REST API, or any Redis via REDIS_URL. Without credentials (local dev) an in-memory map stands in.
import "server-only";

// Vercel's Upstash integration may add a custom prefix (e.g. STORAGE_KV_REST_API_URL), so match on the suffix.
const envBySuffix = (...suffixes: string[]) => {
  for (const suffix of suffixes) {
    const name = Object.keys(process.env).find((n) => n === suffix || n.endsWith(`_${suffix}`));
    if (name && process.env[name]) return process.env[name];
  }
  return undefined;
};
const URL_ = envBySuffix("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL");
const TOKEN = envBySuffix("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");

// Or any Redis over TCP (Vercel's "Redis" integration sets REDIS_URL).
const REDIS_URL = envBySuffix("REDIS_URL");

export const storeConfigured = () => !!((URL_ && TOKEN) || REDIS_URL);
/** In production the in-memory stand-in would lose subscriptions between requests, so it is refused. */
export const storeUsable = () => storeConfigured() || process.env.NODE_ENV !== "production";
/** Names (never values) of storage-looking env vars, to diagnose a missing connection. */
export const storageEnvNames = () => Object.keys(process.env).filter((n) => /KV|REDIS|UPSTASH/i.test(n)).sort();

type Cmd = (string | number)[];
const mem = new Map<string, string | Set<string>>();

function memExec([op, key, ...args]: Cmd): unknown {
  const k = String(key);
  const set = () => {
    let s = mem.get(k);
    if (!(s instanceof Set)) mem.set(k, (s = new Set()));
    return s;
  };
  switch (op) {
    case "SADD":
      return args.filter((a) => !set().has(String(a)) && set().add(String(a))).length;
    case "SREM":
      return args.filter((a) => set().delete(String(a))).length;
    case "SMEMBERS":
      return [...set()];
    case "SCARD":
      return set().size;
    case "GET":
      return typeof mem.get(k) === "string" ? mem.get(k) : null;
    case "SET": {
      if (args.includes("NX") && mem.has(k)) return null;
      mem.set(k, String(args[0]));
      return "OK";
    }
    case "DEL":
      return Number(mem.delete(k));
    case "PING":
      return "PONG";
    default:
      throw new Error(`memory store: ${op} not supported`);
  }
}

// One connection per server instance, opened on first use.
let tcp: Promise<{ sendCommand: (args: string[]) => Promise<unknown> }> | null = null;
function tcpClient() {
  if (!tcp) {
    tcp = import("redis").then(async ({ createClient }) => {
      const c = createClient({ url: REDIS_URL });
      c.on("error", (e: Error) => console.error("redis:", e.message));
      await c.connect();
      return c;
    });
    tcp.catch(() => (tcp = null)); // retry on the next call
  }
  return tcp;
}

async function exec<T>(cmd: Cmd): Promise<T> {
  if (!storeConfigured()) return memExec(cmd) as T;
  if (!(URL_ && TOKEN)) return (await (await tcpClient()).sendCommand(cmd.map(String))) as T;
  const r = await fetch(URL_!, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const j = (await r.json()) as { result?: T; error?: string };
  if (!r.ok || j.error) throw new Error(`store: ${j.error ?? r.status}`);
  return j.result as T;
}

export const MAX_WALLETS_PER_CHAT = 3;

export interface PositionMemo {
  pair: string;
  status: "in" | "edge" | "out";
}
export type WalletMemo = Record<string, PositionMemo>;

const k = {
  chats: "rw:chats",
  wallets: (chat: number) => `rw:chat:${chat}`,
  memo: (chat: number, wallet: string) => `rw:memo:${chat}:${wallet}`,
  lock: "rw:alerts:lock",
};

export const listChats = async () => (await exec<string[]>(["SMEMBERS", k.chats])).map(Number);
export const listWallets = (chat: number) => exec<string[]>(["SMEMBERS", k.wallets(chat)]);

export async function addWallet(chat: number, wallet: string): Promise<"added" | "exists" | "full"> {
  const wallets = await listWallets(chat);
  if (wallets.includes(wallet)) return "exists";
  if (wallets.length >= MAX_WALLETS_PER_CHAT) return "full";
  await exec(["SADD", k.wallets(chat), wallet]);
  await exec(["SADD", k.chats, String(chat)]);
  return "added";
}

export async function removeWallet(chat: number, wallet: string): Promise<boolean> {
  const removed = (await exec<number>(["SREM", k.wallets(chat), wallet])) > 0;
  await exec(["DEL", k.memo(chat, wallet)]);
  if ((await exec<number>(["SCARD", k.wallets(chat)])) === 0) await exec(["SREM", k.chats, String(chat)]);
  return removed;
}

export async function getMemo(chat: number, wallet: string): Promise<WalletMemo | null> {
  const raw = await exec<string | null>(["GET", k.memo(chat, wallet)]);
  return raw ? (JSON.parse(raw) as WalletMemo) : null;
}

export const setMemo = (chat: number, wallet: string, memo: WalletMemo) => exec(["SET", k.memo(chat, wallet), JSON.stringify(memo)]);

/** True for the first caller in `seconds`: keeps a public trigger from running the check too often. */
export const takeLock = async (seconds: number) => (await exec<string | null>(["SET", k.lock, "1", "NX", "EX", seconds])) === "OK";

/** "redis ok" if the database answers, else the error, for the setup check. */
export const storePing = () =>
  exec<string>(["PING"]).then(
    (r) => (r === "PONG" ? "redis ok" : `redis answered ${r}`),
    (e: Error) => `redis error: ${e.message}`,
  );
