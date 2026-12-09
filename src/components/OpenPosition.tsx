"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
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
/** Size of a devnet test position, in devnet SOL. */
const DEVNET_TEST_SOL = 0.2;

type Net = "mainnet" | "devnet";
type Token = { address: string; symbol: string; decimals: number };
type DevnetPool = { address: string; tokenA: Token; tokenB: Token; price: number };

type Status =
  | { kind: "idle" }
  | { kind: "building"; what: string }
  | { kind: "signing"; what: string }
  | { kind: "confirming"; what: string; sig: string }
  | { kind: "swapped"; sig: string }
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
  const { connection: mainnetConn } = useConnection();
  const { publicKey, signTransaction, connected } = useWallet();
  const [net, setNet] = useState<Net>("mainnet");
  const [devPool, setDevPool] = useState<DevnetPool | null>(null);
  const [devPoolError, setDevPoolError] = useState<string | null>(null);
  const [balances, setBalances] = useState<{ net: Net; a: number; b: number; sol: number } | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // Devnet calls go through the same allowlisted proxy, pointed at devnet.
  const devnetConn = useMemo(
    () => (typeof window === "undefined" ? null : new Connection(`${window.location.origin}/api/rpc?cluster=devnet`, "confirmed")),
    [],
  );
  const conn = net === "devnet" ? devnetConn : mainnetConn;

  useEffect(() => {
    if (net !== "devnet" || devPool) return;
    let cancelled = false;
    fetch("/api/devnet-pool")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not read the devnet pool");
        if (!cancelled) setDevPool(j);
      })
      .catch((e) => !cancelled && setDevPoolError(e.message));
    return () => {
      cancelled = true;
    };
  }, [net, devPool]);

  // What we are about to open: the planned mainnet pool, or Orca's devnet SOL/devUSDC test pool
  // with the same percentage range around its own price.
  const last = b.candles[b.candles.length - 1];
  const target = useMemo(() => {
    if (net === "mainnet") {
      const p = b.chain.price;
      const usdA = last ? last.usdA * (p / (last.c || p)) : 0;
      const usdB = p > 0 ? usdA / p : 0;
      return { pool: b.address, tokenA: b.tokenA as Token, tokenB: b.tokenB as Token, price: p, valueB: usdB > 0 ? depositUsd / usdB : 0, usdA, usdB };
    }
    if (!devPool) return null;
    return { pool: devPool.address, tokenA: devPool.tokenA, tokenB: devPool.tokenB, price: devPool.price, valueB: DEVNET_TEST_SOL * devPool.price, usdA: 0, usdB: 0 };
  }, [net, b, last, depositUsd, devPool]);

  const p = target?.price ?? 0;
  const lower = p * (1 + lowerPct / 100);
  const upper = p * (1 + upperPct / 100);
  const L = target && target.valueB > 0 ? liquidityForValue(target.valueB, p, lower, upper) : 0;
  const amt = target ? amountsForLiquidity(L, p, lower, upper) : { a: 0, b: 0 };

  const loadBalances = useCallback(async () => {
    if (!publicKey || !conn || !target) return;
    const tokenBal = async (mint: string) => {
      if (mint === WSOL) return (await conn.getBalance(publicKey)) / 1e9;
      const r = await conn.getTokenAccountsByOwner(publicKey, { mint: new PublicKey(mint) });
      let total = 0;
      for (const acc of r.value) {
        const bal = await conn.getTokenAccountBalance(acc.pubkey);
        total += bal.value.uiAmount ?? 0;
      }
      return total;
    };
    try {
      const [a, bb, sol] = await Promise.all([
        tokenBal(target.tokenA.address),
        tokenBal(target.tokenB.address),
        conn.getBalance(publicKey).then((x) => x / 1e9),
      ]);
      setBalances({ net, a, b: bb, sol });
    } catch {
      setBalances(null);
    }
  }, [publicKey, conn, target, net]);

  useEffect(() => {
    // Subscribing to an external system (wallet balances); state updates arrive async.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (connected) loadBalances();
  }, [connected, loadBalances]);

  const bal = balances?.net === net ? balances : null;
  const tA = target?.tokenA;
  const tB = target?.tokenB;
  const solNeeded = SOL_RESERVE + (tA?.address === WSOL ? amt.a : 0) + (tB?.address === WSOL ? amt.b : 0);
  const short: string[] = [];
  let needDevUsdc = false;
  if (bal && tA && tB) {
    if (tA.address !== WSOL && bal.a < amt.a) short.push(`${num(amt.a - bal.a, 6)} more ${tA.symbol}`);
    if (tB.address !== WSOL && bal.b < amt.b) {
      short.push(`${num(amt.b - bal.b, 6)} more ${tB.symbol}`);
      needDevUsdc = net === "devnet";
    }
    if (bal.sol < solNeeded) short.push(`${num(solNeeded - bal.sol, 4)} more SOL (incl. ~${SOL_RESERVE} SOL for rent and fees)`);
  }
  // Devnet only: swap enough test SOL for the devUSDC side, with headroom for price movement.
  const swapSol = needDevUsdc && bal && p > 0 ? Math.ceil((((amt.b - bal.b) / p) * 1.15 + 0.001) * 1000) / 1000 : 0;

  const explorer = (path: string) => `https://solscan.io/${path}${net === "devnet" ? "?cluster=devnet" : ""}`;

  /** build on the server → sign in the wallet → send → wait for confirmation */
  async function runTx(what: string, url: string, body: object): Promise<{ sig: string; built: Record<string, string> } | null> {
    if (!publicKey || !signTransaction || !conn) return null;
    try {
      setStatus({ kind: "building", what });
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const built = await res.json();
      if (!res.ok) throw new Error(built.error || "Could not build the transaction");

      setStatus({ kind: "signing", what });
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(built.transaction), (c) => c.charCodeAt(0)));
      const signed = await signTransaction(tx);
      const sig = await conn.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });

      setStatus({ kind: "confirming", what, sig });
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        const st = await conn.getSignatureStatuses([sig]);
        const s = st.value[0];
        if (s?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(s.err)}`);
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) {
          loadBalances();
          return { sig, built };
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("Not confirmed within 90 seconds. Check the transaction on Solscan.");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setStatus({ kind: "error", message: friendlyError(message, net) });
      return null;
    }
  }

  const toRaw = (x: number, dec: number) => BigInt(Math.floor(x * 10 ** dec)).toString();

  async function open() {
    if (!target || !publicKey) return;
    const r = await runTx("Open position", "/api/open-position", {
      cluster: net,
      pool: target.pool,
      owner: publicKey.toBase58(),
      tokenMaxA: toRaw(amt.a, target.tokenA.decimals),
      tokenMaxB: toRaw(amt.b, target.tokenB.decimals),
      lowerPrice: lower,
      upperPrice: upper,
      slippageBps: SLIPPAGE_BPS,
    });
    if (r) setStatus({ kind: "done", sig: r.sig, positionMint: r.built.positionMint });
  }

  async function swapForDevUsdc() {
    if (!target || !publicKey || swapSol <= 0) return;
    const r = await runTx("Swap", "/api/swap", {
      pool: target.pool,
      owner: publicKey.toBase58(),
      inputMint: WSOL,
      inputAmount: toRaw(swapSol, 9),
      slippageBps: SLIPPAGE_BPS,
    });
    if (r) setStatus({ kind: "swapped", sig: r.sig });
  }

  const busy = status.kind === "building" || status.kind === "signing" || status.kind === "confirming";
  const busyLabel =
    status.kind === "building"
      ? `${status.what}: building with Orca SDK…`
      : status.kind === "signing"
        ? `${status.what}: approve in your wallet…`
        : status.kind === "confirming"
          ? `${status.what}: confirming on Solana…`
          : null;

  function switchNet(n: Net) {
    if (busy) return;
    setNet(n);
    setStatus({ kind: "idle" });
  }

  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">Open this range on Orca</h3>
          {target && tB && tA ? (
            <p className="mt-0.5 text-xs text-ink-2">
              {net === "mainnet" ? (
                <>
                  At today&apos;s on-chain price ({fmtPrice(p)} {tB.symbol}), a {usd(depositUsd)} position from {fmtPrice(lower)} to{" "}
                  {fmtPrice(upper)} needs:
                </>
              ) : (
                <>
                  Free test: the same {num(lowerPct, 1)}% / +{num(upperPct, 1)}% range on Orca&apos;s devnet {tA.symbol}/{tB.symbol} pool
                  (price {fmtPrice(p)}), sized to {DEVNET_TEST_SOL} devnet SOL. Test tokens have no value.
                </>
              )}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-ink-2">{devPoolError ? `⚠ ${devPoolError}` : "Reading Orca's devnet test pool…"}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label="Network">
            {(["mainnet", "devnet"] as const).map((n) => (
              <button
                key={n}
                onClick={() => switchNet(n)}
                aria-pressed={net === n}
                className={`rounded-md px-2.5 py-1.5 ${net === n ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
              >
                {n === "mainnet" ? "Mainnet" : "Devnet test"}
              </button>
            ))}
          </div>
          <WalletMultiButton />
        </div>
      </div>

      {target && tA && tB && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Amount symbol={tA.symbol} amount={amt.a} valueUsd={net === "mainnet" ? amt.a * target.usdA : null} balance={bal?.a} />
          <Amount symbol={tB.symbol} amount={amt.b} valueUsd={net === "mainnet" ? amt.b * target.usdB : null} balance={bal?.b} />
        </div>
      )}

      {net === "devnet" && (
        <p className="mt-3 text-xs text-ink-3">
          Set your wallet to devnet first (Phantom: Settings → Developer Settings → Testnet Mode → Solana Devnet). Free devnet SOL:{" "}
          <a className="underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a>.
        </p>
      )}

      {connected && target && (
        <div className="mt-3 space-y-2">
          {short.length > 0 && !needDevUsdc && (
            <p className="text-sm text-ink-2">
              <span className="font-medium text-warning">! Not enough funds:</span> you need {short.join(", ")}.{" "}
              {net === "mainnet" ? "Lower the deposit or top up your wallet." : "Get more devnet SOL from the faucet."}
            </p>
          )}
          {needDevUsdc && (
            <button
              onClick={swapForDevUsdc}
              disabled={busy || !bal || bal.sol < swapSol + solNeeded}
              className="w-full rounded-xl border border-accent px-4 py-2.5 font-medium text-ink transition hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy && busyLabel?.startsWith("Swap") ? busyLabel : `Step 1: swap ${swapSol} devnet SOL for ${tB?.symbol} on Orca`}
            </button>
          )}
          <button
            onClick={open}
            disabled={busy || short.length > 0 || L <= 0}
            className="w-full rounded-xl bg-accent px-4 py-2.5 font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy && busyLabel?.startsWith("Open")
              ? busyLabel
              : net === "mainnet"
                ? `Open ${usd(depositUsd)} position`
                : `${needDevUsdc ? "Step 2: open" : "Open"} devnet test position`}
          </button>
          <p className="text-xs text-ink-3">
            One transaction: mints your position NFT and deposits both tokens into the Whirlpool. Slippage limit {SLIPPAGE_BPS / 100}%. About{" "}
            {SOL_RESERVE} SOL goes to rent and fees; most of the rent comes back when you close the position.
          </p>
        </div>
      )}

      {status.kind === "swapped" && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3 text-sm">
          <span className="font-medium" style={{ color: "var(--good)" }}>✓ Swap confirmed.</span>{" "}
          <a className="text-accent underline" href={explorer(`tx/${status.sig}`)} target="_blank" rel="noreferrer">View swap</a>. Now open the
          position.
        </div>
      )}
      {status.kind === "done" && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3 text-sm">
          <span className="font-medium" style={{ color: "var(--good)" }}>
            ✓ Position opened{net === "devnet" ? " on devnet" : ""}.
          </span>{" "}
          <a className="text-accent underline" href={explorer(`tx/${status.sig}`)} target="_blank" rel="noreferrer">
            View transaction
          </a>{" "}
          ·{" "}
          {net === "mainnet" ? (
            <a className="text-accent underline" href="https://www.orca.so/portfolio" target="_blank" rel="noreferrer">
              Manage on Orca
            </a>
          ) : (
            <a className="text-accent underline" href={explorer(`token/${status.positionMint}`)} target="_blank" rel="noreferrer">
              View position NFT
            </a>
          )}
          <div className="mt-1 break-all text-xs text-ink-3">Position NFT {status.positionMint}</div>
        </div>
      )}
      {status.kind === "confirming" && (
        <p className="mt-2 text-xs text-ink-3">
          Sent:{" "}
          <a className="underline" href={explorer(`tx/${status.sig}`)} target="_blank" rel="noreferrer">
            {status.sig.slice(0, 12)}…
          </a>
        </p>
      )}
      {status.kind === "error" && <p className="mt-2 break-words text-sm text-critical">⚠ {status.message}</p>}
    </div>
  );
}

function friendlyError(message: string, net: Net): string {
  if (/reject/i.test(message)) return "You rejected the transaction in your wallet.";
  if (/blockhash not found/i.test(message))
    return net === "devnet"
      ? "The wallet signed for a different network. Switch your wallet to Solana Devnet and try again."
      : "The transaction expired or the wallet is on another network. Make sure your wallet is on Mainnet and try again.";
  return message;
}

function Amount({ symbol, amount, valueUsd, balance }: { symbol: string; amount: number; valueUsd: number | null; balance?: number }) {
  return (
    <div className="rounded-xl border border-line bg-bg p-3">
      <div className="text-xs text-ink-3">{symbol}</div>
      <div className="tabular font-medium">{num(amount, amount < 1 ? 6 : 4)}</div>
      <div className="tabular text-xs text-ink-3">
        {valueUsd != null ? <>≈ {usd(valueUsd)}</> : "test token"}
        {balance != null && <> · wallet {num(balance, 4)}</>}
      </div>
    </div>
  );
}
