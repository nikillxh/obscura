// End-to-end ZK check: prove + verify the margin circuit for a solvent and a
// liquidatable position, asserting the public `solvent` bit each time.
// Run after `npm run setup`.  `npm test` runs this.
import { groth16 } from "snarkjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const WASM = "build/margin_js/margin.wasm";
const ZKEY = "build/margin_final.zkey";
const VKEY = JSON.parse(readFileSync("build/verification_key.json", "utf8"));

const S = 1_000_000n; // 1e6 scaling

// publicSignals layout = [commitment, solvent, price, mmrBps]
async function run(label, input, expectSolvent) {
  const { proof, publicSignals } = await groth16.fullProve(input, WASM, ZKEY);
  const ok = await groth16.verify(VKEY, publicSignals, proof);
  const solvent = publicSignals[1] === "1";
  assert.equal(ok, true, `${label}: proof failed to verify`);
  assert.equal(solvent, expectSolvent, `${label}: expected solvent=${expectSolvent}, got ${solvent}`);
  console.log(`  ok  ${label.padEnd(14)} verify=${ok} solvent=${solvent} commitment=${publicSignals[0].slice(0, 12)}...`);
}

const base = {
  size: (2n * S).toString(),          // 2 contracts
  entry: (3000n * S).toString(),      // entry 3000
  collateral: (1000n * S).toString(), // 1000 margin
  nonce: "12345",
  mmrBps: "500",                      // 5% maintenance
};

console.log("Obscura margin circuit e2e:");
await run("solvent", { ...base, price: (3142n * S).toString() }, true);
await run("liquidatable", { ...base, price: (2400n * S).toString() }, false);
console.log("all checks passed");
process.exit(0);
