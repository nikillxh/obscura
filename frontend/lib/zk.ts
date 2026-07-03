// Client-side Groth16 prover. Runs snarkjs (loaded via CDN) in the browser so
// the secret position never leaves the device. Only the proof and its public
// signals are produced.
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    snarkjs: any;
  }
}

export const SCALE = 1_000_000;

export interface Position {
  size: number; // contracts (long-only)
  entry: number; // entry price
  collateral: number; // margin posted
  nonce: number; // commitment blinding
  mmrBps: number; // maintenance margin rate, basis points
}

export interface ProofResult {
  proof: any;
  publicSignals: string[];
  ok: boolean;
  commitment: string; // publicSignals[0]
  solvent: boolean; // publicSignals[1]
  price: string; // publicSignals[2]
  mmrBps: string; // publicSignals[3]
}

const scaled = (n: number) => BigInt(Math.round(n * SCALE)).toString(); // float -> 1e6 fixed-point string

// Prove in-browser that this position is solvent at `price`, returning the proof,
// its public signals, and a local verify check. Secrets never leave this function.
export async function proveMargin(pos: Position, price: number): Promise<ProofResult> {
  const snarkjs = window.snarkjs;
  if (!snarkjs) throw new Error("snarkjs not loaded");

  const input = {
    size: scaled(pos.size),
    entry: scaled(pos.entry),
    collateral: scaled(pos.collateral),
    nonce: BigInt(pos.nonce).toString(),
    price: scaled(price),
    mmrBps: BigInt(pos.mmrBps).toString(),
  };

  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    "/zk/margin.wasm",
    "/zk/margin_final.zkey",
  );

  const vkey = await (await fetch("/zk/verification_key.json")).json();
  const ok = await snarkjs.groth16.verify(vkey, publicSignals, proof);

  return {
    proof,
    publicSignals,
    ok,
    commitment: publicSignals[0],
    solvent: publicSignals[1] === "1",
    price: publicSignals[2],
    mmrBps: publicSignals[3],
  };
}

// Local mirror of the circuit's economics, for live display only. The circuit
// is the source of truth; this just avoids proving on every keystroke.
export function economics(pos: Position, price: number) {
  const pnl = pos.size * (price - pos.entry);
  const equity = pos.collateral + pnl;
  const maintenance = (pos.size * price * pos.mmrBps) / 10_000;
  const solvent = equity >= maintenance;
  const denom = pos.size * (1 - pos.mmrBps / 10_000);
  const liqPrice = denom > 0 ? (pos.size * pos.entry - pos.collateral) / denom : 0;
  return { pnl, equity, maintenance, solvent, liqPrice };
}
