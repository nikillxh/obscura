# Obscura - Architecture

## Overview

Obscura is a confidential perpetuals settlement layer. A trader's position
(size, entry, collateral) is secret. The protocol enforces solvency and
liquidation through a Groth16 zero-knowledge proof that is verified inside a
Soroban contract using Stellar's native BLS12-381 pairing host functions.

Three components, one shared circuit:

1. **Circuit** (`circuits/margin.circom`) - defines what "solvent" means and
   binds the secret position to a Poseidon commitment.
2. **Prover** (`frontend/src/zk.ts`, snarkjs) - runs in the browser so secrets
   never leave the client.
3. **Verifier + settlement** (`contracts/obscura`) - verifies the proof on-chain
   and updates state (open / prove solvency / liquidate).

## Data flow

```mermaid
flowchart TD
    subgraph client [Browser - private]
        secret["size, entry, collateral, nonce (secret)"]
        pub["mark price, mmrBps (public)"]
        prover["snarkjs Groth16 prover (BLS12-381)"]
        secret --> prover
        pub --> prover
    end

    prover -->|"proof + public signals"| chain

    subgraph chain [Soroban contract]
        verify["verify: native BLS12-381 pairing_check"]
        bind["check commitment == stored AND price == oracle"]
        settle["read solvent bit -> open / prove_solvent / liquidate"]
        verify --> bind --> settle
    end

    prover -.->|"commitment only"| store["on-chain: Poseidon commitment"]
    store -.-> bind
```

## The circuit

`Margin()` computes, over integers scaled by 1e6 (long-only):

- `equity  = collateral + size * (price - entry)`
- `maintenance = notional * mmrBps / 1e4`, where `notional = size * price`
- `solvent = equity >= maintenance`

Two implementation details make this provable cheaply:

- **No division.** The comparison is cross-multiplied to
  `equity * 1e4 >= size * price * mmrBps`, keeping everything in field
  multiplications.
- **Signed values.** PnL can be negative. Both sides of the comparison are
  shifted by `OFFSET = 2^128` before the range-checked comparator, so the
  comparator only ever sees non-negative inputs.

The commitment `Poseidon(size, entry, collateral, nonce)` is exposed as a public
output. It binds every later proof to the exact position registered on-chain,
and the `nonce` blinds it against guessing.

Public signals (order matters, the contract reads by index):
`[commitment, solvent, price, mmrBps]`. Circuit size is ~950 R1CS constraints.

## Curve choice: BLS12-381

The official `stellar/soroban-examples/groth16_verifier` uses BLS12-381 host
functions. To reuse that verified pairing code verbatim, the circuit is compiled
with `circom -p bls12381` and the trusted setup uses a BLS12-381 powers-of-tau.
snarkjs proof coordinates (decimal strings) drop straight into arkworks
`G1Affine`/`G2Affine` in the contract, matching the example's encoding.

## The contract

`contracts/obscura/src/lib.rs`:

| function        | role                                                                    |
| --------------- | ----------------------------------------------------------------------- |
| `init`          | store the circuit verification key                                      |
| `set_price`     | mock oracle: set the current mark price (U256, scaled 1e6)              |
| `open`          | store `Position { commitment, collateral, open }`; size never stored    |
| `prove_solvent` | verify proof, require solvent == 1, commitment == stored, price==oracle |
| `liquidate`     | verify proof, require solvent == 0, pay collateral bounty, close        |
| `verify`        | Groth16 `e(-A,B)·e(alpha,beta)·e(vk_x,gamma)·e(C,delta) == 1`            |

Public signals arrive as `Vec<U256>` and are converted to `Fr` for the pairing.
Because the proof binds all four signals, reconstructing them from typed
arguments and checking the business values (commitment, price, solvent bit)
against on-chain state is sound: a mismatch either fails a state check or fails
the pairing.

## Trust boundaries

- **Secret, client-only:** size, entry, collateral, nonce.
- **Public, on-chain:** commitment, solvent bit, mark price, mmrBps, collateral
  amount.
- **Trusted:** the oracle price (mocked here) and the trusted-setup ceremony.

## What ZK buys

Without the proof, enforcing solvency would require revealing the position.
With it, the contract enforces solvency and liquidation correctness while
learning only one bit. That is the load-bearing role of zero-knowledge in
Obscura.
