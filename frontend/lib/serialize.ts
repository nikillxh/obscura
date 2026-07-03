import { Buffer } from "buffer";

// Serialize snarkjs Groth16 output (decimal coordinate strings) into the exact
// byte layout the Obscura contract stores and the Soroban BLS12-381 host
// functions expect. Verified byte-for-byte against build/payload.json.
//
//   G1 = BE48(x) || BE48(y)                            (96 bytes)
//   G2 = BE48(x1) || BE48(x0) || BE48(y1) || BE48(y0)  (192 bytes)
//
// snarkjs points: pi_a = [x, y, 1]; pi_b = [[x0, x1], [y0, y1], [1, 0]].

// One field element as a fixed 48-byte big-endian buffer (pads short values, rejects oversized).
export function be48(dec: string): Buffer {
  const h = BigInt(dec).toString(16);
  if (h.length > 96) throw new Error(`field element too large: ${dec}`);
  return Buffer.from(h.padStart(96, "0"), "hex");
}

type G1 = readonly [string, string, ...string[]];
type G2 = readonly [readonly [string, string], readonly [string, string], ...unknown[]];

// G1 point -> 96 bytes: x then y.
export const g1Bytes = (p: G1): Buffer => Buffer.concat([be48(p[0]), be48(p[1])]);

// G2 point -> 192 bytes: the contract wants each Fp2 limb swapped (x1,x0,y1,y0).
export const g2Bytes = (p: G2): Buffer =>
  Buffer.concat([be48(p[0][1]), be48(p[0][0]), be48(p[1][1]), be48(p[1][0])]);

export interface SnarkProof {
  pi_a: G1;
  pi_b: G2;
  pi_c: G1;
}

// Pack a snarkjs proof into the bindings' `Proof` shape ({ a, b, c }: Buffer).
export function toProof(proof: SnarkProof): { a: Buffer; b: Buffer; c: Buffer } {
  return { a: g1Bytes(proof.pi_a), b: g2Bytes(proof.pi_b), c: g1Bytes(proof.pi_c) };
}

// Public signals (decimal strings) -> bigints for the contract's Vec<U256>.
export const toSignals = (publicSignals: string[]): bigint[] =>
  publicSignals.map((s) => BigInt(s));
