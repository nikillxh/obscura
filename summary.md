# Obscura — Summary (for AI / future work)

Condensed state of the project so an agent can continue without re-reading
everything.

## What it is

Obscura = "ZK leverage": confidential perpetuals settlement on Stellar. Secret
position (size, entry, collateral); a Groth16 proof (BLS12-381) proves solvency
/ liquidation; a Soroban contract verifies it with native pairing and settles.
The chain learns only a solvent bit + a Poseidon commitment.

## Status: working end to end, all layers tested

- Circuit compiled, trusted setup done, proves + verifies. `npm test` green.
- Contract verifies REAL proofs on-chain (soroban test env). `cargo test` = 5/5 green.
- Frontend does real in-browser proving; Playwright e2e green (open -> prove
  SOLVENT -> crash price -> prove LIQUIDATABLE -> liquidate). Builds clean.
- Commitment `31737245745854...4432483170` is identical across circuit,
  contract and browser (same position binds everywhere).

## File map

- `circuits/margin.circom` — circuit. BLS12-381 (`-p bls12381`). ~950 constraints.
  Public signals `[commitment, solvent, price, mmrBps]`. Long-only. No division
  (cross-multiplied). Signed PnL shifted by `OFFSET = 2^128` before comparator.
- `scripts/setup.sh` — circom compile + powers-of-tau + groth16 setup. Uses
  circom at `~/.cargo/bin/circom` (not on PATH), `CURVE=bls12381`, `PTAU_POWER=14`.
- `scripts/prove.mjs` — node e2e prove/verify. Ends with `process.exit(0)`
  (snarkjs leaves worker threads alive otherwise — important gotcha).
- `scripts/gen_testdata.mjs` — writes `build/proof_*.json`, `build/public_*.json`
  and `contracts/obscura/src/testdata.rs`. Also needs `process.exit(0)`.
- `contracts/obscura/` — `soroban-sdk` 25.1.0. `src/lib.rs` (verifier + logic),
  `src/test.rs` (uses arkworks to build points + U256 from decimal),
  `src/testdata.rs` (generated, gitignored-worthy).
- `frontend/` — Vite React TS. `src/zk.ts` (browser prover, snarkjs from CDN in
  `index.html`), `src/App.tsx` (UI), `src/index.css` (design system, yellow XOTC
  style). Artifacts served from `frontend/public/zk/` (copied from `build/`).
  `e2e.mjs` = Playwright test. `data-testid`: `commitment`, `status`.

## Key decisions

- Chose Circom+snarkjs+Groth16 over RISC Zero: fully prove/verify locally and in
  the browser with no Docker/Bonsai/testnet, so it is testable in this env.
- Chose BLS12-381 (not BN254) to reuse the official soroban-examples verifier
  verbatim. Circuit recompiled `-p bls12381`; setup redone on BLS ptau.
- Poseidon over BLS field is non-standard (circomlib constants are bn254) but
  fine: commitment is only ever produced by the circuit and compared for
  equality on-chain; never recomputed off-circuit.

## Env gotchas

- `circom` is at `~/.cargo/bin/circom` (v2.2.3), NOT on PATH.
- `stellar-cli` install FAILS: needs rustc 1.93, system has 1.91. So no testnet
  deploy from here. Contract is verified via `cargo test` (native soroban test
  env) instead.
- snarkjs hangs at exit without `process.exit(0)`.
- Noir (`~/.nargo`), foundry, docker all present if needed later.

## Honest mocks / limits

- Oracle mocked (`set_price`). Long-only. UI settlement simulated (no deployed
  contract yet). Trusted setup is single-contributor demo. Liquidation uses
  position secrets (real design: keeper + view key).

## Next steps (priority order)

1. Deploy contract to testnet (needs rustc 1.93 for stellar-cli) and wire
   `frontend/src/zk.ts` submission path (encode `Vec<U256>` args, sign via
   Freighter). Replace "TX (SIMULATED)" with a real tx hash + explorer link.
2. Real oracle (Reflector) with staleness check in `check_bindings`.
3. Shorts: signed `size` in circuit.
4. Record 2-3 min demo video.

## Contract API quick ref

`init(vk)`, `set_price(U256)`, `get_price()`, `open(owner, commitment:U256,
collateral:i128)`, `prove_solvent(owner, proof, pub_signals:Vec<U256>) -> bool`,
`liquidate(owner, liquidator, proof, pub_signals) -> i128`.
Errors: NotInitialized, MalformedVerifyingKey, InvalidProof, CommitmentMismatch,
StalePrice, NotSolvent, StillSolvent, NoPosition.
