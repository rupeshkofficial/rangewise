// Builds an unsigned-by-user "open position" transaction with Orca's official SDK.
// The only signatures added here are for throwaway keypairs the SDK generates
// (the new position NFT mint and a temporary wrapped-SOL account). The user's
// wallet signs in the browser; no user key ever reaches the server.
import "server-only";
import { openPositionInstructions } from "@orca-so/whirlpools";
import {
  getSetComputeUnitLimitInstruction,
  getSetComputeUnitPriceInstruction,
} from "@solana-program/compute-budget";
import {
  address,
  appendTransactionMessageInstructions,
  createNoopSigner,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  partiallySignTransactionMessageWithSigners,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
} from "@solana/kit";
import { getRpcUrl } from "./whirlpool";

export interface OpenPositionRequest {
  pool: string;
  owner: string;
  /** Max token amounts in base units (strings to survive JSON). */
  tokenMaxA: string;
  tokenMaxB: string;
  lowerPrice: number;
  upperPrice: number;
  slippageBps: number;
}

export interface OpenPositionTx {
  transaction: string; // base64 wire transaction, partially signed
  positionMint: string;
  initializationCostLamports: string;
  quote: { tokenEstA: string; tokenEstB: string; tokenMaxA: string; tokenMaxB: string; liquidity: string };
  lastValidBlockHeight: string;
}

export async function buildOpenPositionTx(req: OpenPositionRequest): Promise<OpenPositionTx> {
  const rpc = createSolanaRpc(getRpcUrl());
  const owner = createNoopSigner(address(req.owner));

  const res = await openPositionInstructions(
    rpc,
    address(req.pool),
    { tokenMaxA: BigInt(req.tokenMaxA), tokenMaxB: BigInt(req.tokenMaxB) },
    req.lowerPrice,
    req.upperPrice,
    { slippageToleranceBps: req.slippageBps, funder: owner },
  );

  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(owner, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) =>
      appendTransactionMessageInstructions(
        [
          getSetComputeUnitLimitInstruction({ units: 400_000 }),
          getSetComputeUnitPriceInstruction({ microLamports: 50_000 }),
          ...res.instructions,
        ],
        m,
      ),
  );
  // Signs with the SDK's generated keypairs only; the noop owner signer is skipped.
  const signed = await partiallySignTransactionMessageWithSigners(message);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const q = (res as any).quote ?? {};
  const s = (v: unknown) => (v == null ? "0" : String(v));
  return {
    transaction: getBase64EncodedWireTransaction(signed),
    positionMint: res.positionMint,
    initializationCostLamports: s(res.initializationCost),
    quote: {
      tokenEstA: s(q.tokenEstA),
      tokenEstB: s(q.tokenEstB),
      tokenMaxA: s(q.tokenMaxA),
      tokenMaxB: s(q.tokenMaxB),
      liquidity: s(q.liquidityDelta),
    },
    lastValidBlockHeight: s(blockhash.lastValidBlockHeight),
  };
}
