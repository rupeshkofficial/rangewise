// Builds transactions with Orca's official SDK for the user's wallet to sign.
// The only signatures added here are for throwaway keypairs the SDK generates
// (the new position NFT mint and a temporary wrapped-SOL account). The user's
// wallet signs in the browser; no user key ever reaches the server.
import "server-only";
import { openPositionInstructions, swapInstructions, WhirlpoolDeployment } from "@orca-so/whirlpools";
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
  type Instruction,
  partiallySignTransactionMessageWithSigners,
  pipe,
  type Rpc,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type SolanaRpcApi,
  type TransactionSigner,
} from "@solana/kit";
import { type Cluster, getRpcUrl } from "./whirlpool";

export interface OpenPositionRequest {
  cluster: Cluster;
  pool: string;
  owner: string;
  /** Max token amounts in base units (strings to survive JSON). */
  tokenMaxA: string;
  tokenMaxB: string;
  lowerPrice: number;
  upperPrice: number;
  slippageBps: number;
}

export interface SwapRequest {
  cluster: Cluster;
  pool: string;
  owner: string;
  inputMint: string;
  /** Exact input in base units. */
  inputAmount: string;
  slippageBps: number;
}

export interface BuiltTx {
  transaction: string; // base64 wire transaction, partially signed
  lastValidBlockHeight: string;
}

export interface OpenPositionTx extends BuiltTx {
  positionMint: string;
  initializationCostLamports: string;
}

const deployment = (cluster: Cluster) => (cluster === "devnet" ? WhirlpoolDeployment.devnet : WhirlpoolDeployment.mainnet);

async function toTransaction(rpc: Rpc<SolanaRpcApi>, owner: TransactionSigner, instructions: readonly Instruction[]): Promise<BuiltTx> {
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
          ...instructions,
        ],
        m,
      ),
  );
  // Signs with the SDK's generated keypairs only; the noop owner signer is skipped.
  const signed = await partiallySignTransactionMessageWithSigners(message);
  return {
    transaction: getBase64EncodedWireTransaction(signed),
    lastValidBlockHeight: String(blockhash.lastValidBlockHeight),
  };
}

export async function buildOpenPositionTx(req: OpenPositionRequest): Promise<OpenPositionTx> {
  const rpc = createSolanaRpc(getRpcUrl(req.cluster));
  const owner = createNoopSigner(address(req.owner));
  const res = await openPositionInstructions(
    rpc,
    address(req.pool),
    { tokenMaxA: BigInt(req.tokenMaxA), tokenMaxB: BigInt(req.tokenMaxB) },
    req.lowerPrice,
    req.upperPrice,
    { slippageToleranceBps: req.slippageBps, funder: owner, whirlpoolDeployment: deployment(req.cluster) },
  );
  const tx = await toTransaction(rpc, owner, res.instructions);
  return { ...tx, positionMint: res.positionMint, initializationCostLamports: String(res.initializationCost ?? 0) };
}

export async function buildSwapTx(req: SwapRequest): Promise<BuiltTx> {
  const rpc = createSolanaRpc(getRpcUrl(req.cluster));
  const owner = createNoopSigner(address(req.owner));
  const res = await swapInstructions(
    rpc,
    { inputAmount: BigInt(req.inputAmount), mint: address(req.inputMint) },
    address(req.pool),
    { slippageToleranceBps: req.slippageBps, signer: owner, whirlpoolDeployment: deployment(req.cluster) },
  );
  return toTransaction(rpc, owner, res.instructions);
}
