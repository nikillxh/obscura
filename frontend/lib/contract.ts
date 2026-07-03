import { Client, networks } from "obscura";
import { signTransaction } from "./wallet";
import { toProof, toSignals, type SnarkProof } from "./serialize";

const CONTRACT_ID = process.env.NEXT_PUBLIC_CONTRACT_ID || networks.testnet.contractId;
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org";
const PASSPHRASE = process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE || networks.testnet.networkPassphrase;

// stellar.expert link for a transaction hash.
export const explorerTx = (hash: string) =>
  `https://stellar.expert/explorer/testnet/tx/${hash}`;

// stellar.expert link for the deployed contract.
export const explorerContract = () =>
  `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

// A bindings client bound to this wallet, signing through Freighter.
function makeClient(publicKey: string) {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey,
    signTransaction,
  });
}

// AssembledTransaction.signAndSend returns a SentTransaction; dig out the hash.
/* eslint-disable @typescript-eslint/no-explicit-any */
function txHash(sent: any): string {
  return (
    sent?.sendTransactionResponse?.hash ??
    sent?.getTransactionResponse?.txHash ??
    sent?.result?.hash ??
    ""
  );
}

const SCALE = 1_000_000;
const toU256Price = (mark: number) => BigInt(Math.round(mark * SCALE)); // mark -> 1e6-scaled oracle value

export interface OnChain {
  open(commitment: string, collateral: number): Promise<string>;
  setPrice(mark: number): Promise<string>;
  proveSolvent(proof: SnarkProof, publicSignals: string[]): Promise<string>;
  liquidate(owner: string, proof: SnarkProof, publicSignals: string[]): Promise<string>;
}

// All state-changing calls are signed by `wallet` via Freighter and sent to
// testnet. Each returns the transaction hash for an explorer link.
export function onChain(wallet: string): OnChain {
  const client = makeClient(wallet);
  // force: true so verify-only calls (prove_solvent just emits an event and is
  // seen as read-only by the SDK) still submit a real transaction.
  const send = async (tx: any) => {
    const sent = await tx.signAndSend({ force: true });
    return txHash(sent);
  };
  return {
    // Store the position's commitment + collateral on-chain (size/entry stay hidden).
    async open(commitment, collateral) {
      const tx = await client.open({
        owner: wallet,
        commitment: BigInt(commitment),
        collateral: BigInt(Math.round(collateral * SCALE)),
      });
      return send(tx);
    },
    // Update the mock oracle price the proof will be checked against.
    async setPrice(mark) {
      const tx = await client.set_price({ price: toU256Price(mark) });
      return send(tx);
    },
    // Submit the solvency proof; the contract verifies it and records the solvent bit.
    async proveSolvent(proof, publicSignals) {
      const tx = await client.prove_solvent({
        owner: wallet,
        proof: toProof(proof),
        pub_signals: toSignals(publicSignals),
      });
      return send(tx);
    },
    // Submit an underwater proof to liquidate `owner`; caller becomes the liquidator.
    async liquidate(owner, proof, publicSignals) {
      const tx = await client.liquidate({
        owner,
        liquidator: wallet,
        proof: toProof(proof),
        pub_signals: toSignals(publicSignals),
      });
      return send(tx);
    },
  };
}
