// End-to-end validation of the browser submit path against the LIVE testnet
// contract. Uses the exact JS serializer + generated bindings the frontend
// uses, but signs with a local funded key instead of Freighter. If the proof
// bytes were wrong, the contract's BLS verify would revert and the assemble
// step below would throw. Run: SECRET=S... node frontend/browser_submit_check.mjs
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, networks, Keypair, contract } from "obscura";
import { toProof, toSignals } from "./lib/serialize.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(resolve(root, p), "utf8"));

const secret = process.env.SECRET;
if (!secret) throw new Error("set SECRET env to a funded testnet secret key (S...)");

const kp = Keypair.fromSecret(secret);
const owner = kp.publicKey();
const passphrase = networks.testnet.networkPassphrase;
const signer = contract.basicNodeSigner(kp, passphrase);

const client = new Client({
  contractId: networks.testnet.contractId,
  networkPassphrase: passphrase,
  rpcUrl: "https://soroban-testnet.stellar.org",
  publicKey: owner,
  signTransaction: signer.signTransaction,
});

const solvent = read("build/proof_solvent.json");
const solventPub = read("build/public_solvent.json");
const liq = read("build/proof_liq.json");
const liqPub = read("build/public_liq.json");

const link = (h) => `https://stellar.expert/explorer/testnet/tx/${h}`;
const send = async (label, txPromise) => {
  const tx = await txPromise; // assembles + simulates (throws on contract revert)
  const sent = await tx.signAndSend({ force: true });
  const hash = sent?.sendTransactionResponse?.hash ?? "";
  console.log(`  ${label}: ${hash ? link(hash) : "(sent)"}`);
  return sent;
};
const show = (v) => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x));

console.log("owner:", owner);

await send("set_price(solvent)", client.set_price({ price: BigInt(solventPub[2]) }));
await send("open", client.open({
  owner,
  commitment: BigInt(solventPub[0]),
  collateral: 1_000_000_000n,
}));
const ps = await send("prove_solvent", client.prove_solvent({
  owner,
  proof: toProof(solvent),
  pub_signals: toSignals(solventPub),
}));
console.log("  prove_solvent result:", show(ps.result));

await send("set_price(liq)", client.set_price({ price: BigInt(liqPub[2]) }));
const lq = await send("liquidate", client.liquidate({
  owner,
  liquidator: owner,
  proof: toProof(liq),
  pub_signals: toSignals(liqPub),
}));
console.log("  liquidate result (bounty):", show(lq.result));

console.log("BROWSER SUBMIT CHECK PASSED");
process.exit(0);
