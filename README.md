# Obscura — ZK Leverage

**Confidential perpetuals settlement on Stellar.** Trade leverage with your
position size, entry price and collateral kept secret. Solvency and liquidation
are decided by a zero-knowledge proof that is verified on-chain with Stellar's
native BLS12-381 pairing. The network learns a single bit — solvent or
liquidatable — and never your position.

Built for the "Real-World ZK on Stellar" hackathon.

![Obscura UI](frontend/e2e-solvent.png)

---

## Why this is interesting

Public order books leak everything: your size, your entry, and therefore your
liquidation level. On a transparent chain, anyone can see when you are about to
get liquidated and trade against you. Obscura keeps the position private while
still letting the protocol enforce the one thing it must: that a position is
adequately collateralised, and that liquidations are only triggered when a
position is genuinely underwater.

The zero-knowledge proof is load-bearing. Without it there is no way to enforce
solvency without revealing the position; with it, solvency is enforced and the
position stays hidden.

## How it works

```
size, entry, collateral (SECRET) ─┐
nonce                             ├─►  Groth16 circuit  ─►  proof + public signals
mark price, mmrBps (PUBLIC) ──────┘         │                    │
                                            │                    ▼
                    Poseidon commitment ◄───┘        [commitment, solvent, price, mmrBps]
                                                                 │
                                                                 ▼
                                            Soroban contract verifies the proof with
                                            native BLS12-381 pairing, checks commitment
                                            == stored and price == oracle, then settles.
```

Public signals of the proof:

| index | signal       | meaning                                        |
| ----- | ------------ | ---------------------------------------------- |
| 0     | `commitment` | Poseidon(size, entry, collateral, nonce)       |
| 1     | `solvent`    | 1 if equity ≥ maintenance margin, else 0       |
| 2     | `price`      | mark price used (must equal the oracle)        |
| 3     | `mmrBps`     | maintenance margin rate, basis points          |

The contract never sees size, entry or collateral. It only checks that a valid
proof exists for the committed position at the live oracle price, and reads the
solvent bit.

## Tech stack

- **Circuit:** Circom 2, Groth16 over **BLS12-381**, Poseidon commitment (circomlib).
- **Prover:** snarkjs, run **in the browser** — the secret position never leaves the client.
- **Contract:** Soroban (Rust, `soroban-sdk` 25), Groth16 verification via native
  BLS12-381 host functions, following `stellar/soroban-examples/groth16_verifier`.
- **Frontend:** React + Vite + TypeScript.

## Repository layout

```
circuits/margin.circom          the ZK circuit (margin/solvency + Poseidon commitment)
scripts/setup.sh                compile circuit + Groth16 trusted setup
scripts/prove.mjs               node e2e: prove + verify solvent and liquidatable cases
scripts/gen_testdata.mjs        emit proof artifacts + Rust test vectors
contracts/obscura/              Soroban contract + tests
  src/lib.rs                    verifier + open / prove_solvent / liquidate / oracle
  src/test.rs                   5 tests against real proofs
  src/testdata.rs               generated proof vectors (do not edit)
frontend/                       React app (browser proving + XOTC-style UI)
  src/zk.ts                     browser Groth16 prover
  src/App.tsx                   two-panel confidential-perps UI
  e2e.mjs                       Playwright end-to-end test
architecture.md                 design and data flow
summary.md                      condensed state for future work
```

## Run it

Prerequisites: Node 20+, Rust, [circom 2](https://docs.circom.io/), Docker not required.

```bash
# 1. circuit + trusted setup (writes build/)
npm install
npm run setup

# 2. prove + verify off-chain (solvent and liquidatable)
npm test

# 3. regenerate contract test vectors, then run the on-chain verifier tests
node scripts/gen_testdata.mjs
cd contracts/obscura && cargo test

# 4. frontend (browser proving)
cd frontend && npm install && npm run dev
```

## Testing

Every layer is tested:

- **Circuit:** `npm test` proves and verifies a solvent and a liquidatable
  position, asserting the public `solvent` bit each time.
- **Contract:** `cargo test` runs 5 tests using **real Groth16 proofs**,
  verifying on-chain that solvency passes, liquidation pays a bounty, and that
  wrong price / wrong solvency / wrong direction are all rejected.
- **Frontend:** `node frontend/e2e.mjs` drives a headless browser through the
  full open → prove (solvent) → crash price → prove (liquidatable) → liquidate
  flow with the real in-browser prover, and asserts the status transitions.

The commitment `31737245745854...` is identical across the circuit, the contract
tests and the browser, which shows the same position binds end to end.

## Honest limitations (work in progress)

- **Oracle is mocked.** `set_price` sets the mark price directly. Production
  would read a feed such as Reflector and bind freshness.
- **Long-only.** Shorts (negative size) need signed handling in the circuit;
  omitted for the hackathon window.
- **Settlement is simulated in the UI.** The contract and its verification are
  real and fully tested with `cargo test`, but the frontend does not submit to a
  live testnet contract yet. `stellar-cli` currently needs rustc 1.93 to build;
  deploying and wiring the frontend to a deployed contract id is the next step.
- **Trusted setup is a demo ceremony** (single contributor). A real deployment
  needs a proper multi-party ceremony.
- **Liquidation proof** uses the position secrets to prove `solvent == 0`. A
  production design gives a keeper the data via a view key so liquidations are
  permissionless in practice, not just in the contract.

None of these affect the core claim: a real ZK proof, verified on-chain with
Stellar's native pairing, is what enforces confidential solvency.
