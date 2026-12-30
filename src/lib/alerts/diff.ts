// Compares a wallet's positions with what was last seen and decides which changes deserve a message.
// Pure (no I/O) so it can be unit-tested.
import type { WalletMemo } from "./store";

export interface PositionNow {
  positionMint: string;
  whirlpool: string;
  pair: string;
  status: "in" | "edge" | "out";
  price: number;
  lower: number;
  upper: number;
}

export type AlertKind = "out" | "edge" | "back";
export interface AlertEvent {
  kind: AlertKind;
  position: PositionNow;
}

/**
 * Messages only on transitions that call for action:
 *  in → edge: "near the edge";  in/edge → out: "out of range";  out → in/edge: "back in range".
 * edge → in is quiet, and new or closed positions are recorded without a message.
 * `pair` falls back to the remembered name, because the scheduled check skips CoinGecko and only knows mint addresses.
 */
export function diffPositions(prev: WalletMemo | null, now: PositionNow[]): { events: AlertEvent[]; memo: WalletMemo } {
  const events: AlertEvent[] = [];
  const memo: WalletMemo = {};
  for (const p of now) {
    const before = prev?.[p.positionMint];
    const pair = before && p.pair.includes("…") ? before.pair : p.pair;
    const position = { ...p, pair };
    memo[p.positionMint] = { pair, status: p.status };
    if (!before || before.status === p.status) continue;
    if (p.status === "out") events.push({ kind: "out", position });
    else if (before.status === "out") events.push({ kind: "back", position });
    else if (p.status === "edge") events.push({ kind: "edge", position });
  }
  return { events, memo };
}
