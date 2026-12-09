"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { amountsForLiquidity, liquidityForValue } from "@/lib/clmm";
import { num, price as fmtPrice, usd } from "@/lib/format";
import type { PoolBundle } from "@/lib/types";

const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false },
);

const WSOL = "So11111111111111111111111111111111111111112";
/** SOL kept aside for the position NFT rent, token accounts and fees. */
const SOL_RESERVE = 0.015;
const SLIPPAGE_BPS = 100;

type Status =
  | { kind: "idle" }
  | { kind: "building" }
  | { kind: "signing" }
  | { kind: "confirming"; sig: string }
  | { kind: "done"; sig: string; positionMint: string }
  | { kind: "error"; message: string };

export default function OpenPosition({
  bundle: b,
  lowerPct,
  upperPct,
  depositUsd,
}: {
  bundle: PoolBundle;
  lowerPct: number;
  upperPct: number;
  depositUsd: number;
}) {
  const { connection } = useConnection();
  const { publicKey, signTransaction, connected } = useWallet();
  const [balances, setBalances] = useState<{ a: number; b: number; sol: number } | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const p = b.chain.price;
  const lower = p * (1 + lowerPct / 100);
  const upper = p * (1 + upperPct / 100);
  const last = b.candles[b.candles.length - 1];
  const usdA = last ? last.usdA * (p / (last.c || p)) : 0;
  const usdB = p > 0 ? usdA / p : 0;
  const L = usdB > 0 ? liquidityForValue(depositUsd / usdB, p, lower, upper) : 0;
  const amt = amountsForLiquidity(L, p, lower, upper);

  const loadBalances = useCallback(async () => {
    if (!publicKey) return;
    const tokenBal = async (mint: string) => {
      if (mint === WSOL) return (await connection.getBalance(publicKey)) / 1e9;
      const r = await connection.getTokenAccountsByOwner(publicKey, { mint: new PublicKey(mint) });
      let total = 0;
      for (const acc of r.value) {
        const bal = await connection.getTokenAccountBalance(acc.pubkey);
        total += bal.value.uiAmount ?? 0;
      }
      return total;
    };
    try {
      const [a, bb, sol] = await Promise.all([
        tokenBal(b.tokenA.address),
        tokenBal(b.tokenB.address),
        connection.getBalance(publicKey).then((x) => x / 1e9),
      ]);
      setBalances({ a, b: bb, sol });
    } catch {
      setBalances(null);
    }
  }, [publicKey, connection, b.tokenA.address, b.tokenB.address]);

  useEffect(() => {
    // Subscribing to an external system (wallet balances); state updates arrive async.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (connected) loadBalances();
  }, [connected, loadBalances]);

  const solNeeded = SOL_RESERVE + (b.tokenA.address === WSOL ? amt.a : 0) + (b.tokenB.address === WSOL ? amt.b : 0);
  const short: string[] = [];
  if (balances) {
    if (b.tokenA.address !== WSOL && balances.a < amt.a) short.push(`${num(amt.a - balances.a, 6)} more ${b.tokenA.symbol}`);
    if (b.tokenB.address !== WSOL && balances.b < amt.b) short.push(`${num(amt.b - balances.b, 6)} more ${b.tokenB.symbol}`);
    if (balances.sol < solNeeded) short.push(`${num(solNeeded - balances.sol, 4)} more SOL (incl. ~${SOL_RESERVE} SOL for rent and fees)`);
  }

  async function open() {
    if (!publicKey || !signTransaction) return;
    try {
      setStatus({ kind: "building" });
      const toRaw = (x: number, dec: number) => BigInt(Math.floor(x * 10 ** dec)).toString();
      const res = await fetch("/api/open-position", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pool: b.address,
          owner: publicKey.toBase58(),
          tokenMaxA: toRaw(amt.a, b.tokenA.decimals),
          tokenMaxB: toRaw(amt.b, b.tokenB.decimals),
          lowerPrice: lower,
          upperPrice: upper,
          slippageBps: SLIPPAGE_BPS,
        }),
      });
      const built = await res.json();
      if (!res.ok) throw new Error(built.error || "Could not build the transaction");

      setStatus({ kind: "signing" });
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(built.transaction), (c) => c.charCodeAt(0)));
      const signed = await signTransaction(tx);
      const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });

      setStatus({ kind: "confirming", sig });
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        const st = await connection.getSignatureStatuses([sig]);
        const s = st.value[0];
        if (s?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(s.err)}`);
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) {
          setStatus({ kind: "done", sig, positionMint: built.positionMint });
          loadBalances();
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("Not confirmed within 90 seconds. Check the transaction on Solscan.");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setStatus({ kind: "error", message: /reject/i.test(message) ? "You rejected the transaction in your wallet." : message });
    }
  }

  const busy = status.kind === "building" || status.kind === "signing" || status.kind === "confirming";

  return (
    <div id="open" className="rounded-2xl border border-line bg-surface-1 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">Open this range on Orca</h2>
          <p className="mt-0.5 text-xs text-ink-2">
            At today&apos;s on-chain price ({fmtPrice(p)} {b.tokenB.symbol}), a {usd(depositUsd)} position from {fmtPrice(lower)} to{" "}
            {fmtPrice(upper)} needs:
          </p>
        </div>
        <WalletMultiButton />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Amount symbol={b.tokenA.symbol} amount={amt.a} valueUsd={amt.a * usdA} balance={balances?.a} />
        <Amount symbol={b.tokenB.symbol} amount={amt.b} valueUsd={amt.b * usdB} balance={balances?.b} />
      </div>

      {connected && (
        <div className="mt-3 space-y-2">
          {short.length > 0 && (
            <p className="text-sm text-ink-2">
              <span className="font-medium text-warning">! Not enough funds:</span> you need {short.join(", ")}. Lower the deposit or top up
              your wallet.
            </p>
          )}
          <button
            onClick={open}
            disabled={busy || short.length > 0 || L <= 0}
            className="w-full rounded-xl bg-accent px-4 py-2.5 font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {status.kind === "building"
              ? "Building transaction with Orca SDK…"
              : status.kind === "signing"
                ? "Approve in your wallet…"
                : status.kind === "confirming"
                  ? "Confirming on Solana…"
                  : `Open ${usd(depositUsd)} position`}
          </button>
          <p className="text-xs text-ink-3">
            One transaction: mints your position NFT and deposits both tokens into the Whirlpool. Slippage limit {SLIPPAGE_BPS / 100}%. About{" "}
            {SOL_RESERVE} SOL goes to rent and fees; most of the rent comes back when you close the position.
          </p>
        </div>
      )}

      {status.kind === "done" && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3 text-sm">
          <span className="font-medium" style={{ color: "var(--good)" }}>✓ Position opened.</span>{" "}
          <a className="text-accent underline" href={`https://solscan.io/tx/${status.sig}`} target="_blank" rel="noreferrer">
            View transaction
          </a>{" "}
          ·{" "}
          <a className="text-accent underline" href="https://www.orca.so/portfolio" target="_blank" rel="noreferrer">
            Manage on Orca
          </a>
          <div className="mt-1 text-xs text-ink-3">Position NFT {status.positionMint}</div>
        </div>
      )}
      {status.kind === "confirming" && (
        <p className="mt-2 text-xs text-ink-3">
          Sent:{" "}
          <a className="underline" href={`https://solscan.io/tx/${status.sig}`} target="_blank" rel="noreferrer">
            {status.sig.slice(0, 12)}…
          </a>
        </p>
      )}
      {status.kind === "error" && <p className="mt-2 text-sm text-critical">⚠ {status.message}</p>}
    </div>
  );
}

function Amount({ symbol, amount, valueUsd, balance }: { symbol: string; amount: number; valueUsd: number; balance?: number }) {
  return (
    <div className="rounded-xl border border-line bg-bg p-3">
      <div className="text-xs text-ink-3">{symbol}</div>
      <div className="tabular font-medium">{num(amount, amount < 1 ? 6 : 4)}</div>
      <div className="tabular text-xs text-ink-3">
        ≈ {usd(valueUsd)}
        {balance != null && <> · wallet {num(balance, 4)}</>}
      </div>
    </div>
  );
}
