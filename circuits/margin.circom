pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";

// Obscura confidential-perps margin proof.
// Proves a hidden long position is solvent (or liquidatable) at a public mark
// price, without revealing size, entry or collateral.
//
// All monetary values are integers scaled by 1e6. Long-only in this version
// (size >= 0). Signed PnL is handled by cross-multiplying to avoid division
// and shifting into the positive domain with OFFSET before comparison.
template Margin() {
    // Private witness: the position. Never leaves the prover.
    signal input size;        // contracts, scaled 1e6, >= 0
    signal input entry;       // entry price, scaled 1e6
    signal input collateral;  // margin posted, scaled 1e6
    signal input nonce;       // commitment blinding

    // Public inputs.
    signal input price;       // mark price, scaled 1e6
    signal input mmrBps;      // maintenance margin rate, basis points

    // Public outputs.
    signal output commitment; // Poseidon(size, entry, collateral, nonce)
    signal output solvent;    // 1 if equity >= maintenance margin, else 0

    // Bind the secret position to an on-chain commitment.
    component pos = Poseidon(4);
    pos.inputs[0] <== size;
    pos.inputs[1] <== entry;
    pos.inputs[2] <== collateral;
    pos.inputs[3] <== nonce;
    commitment <== pos.out;

    // equity (scaled 1e6) = collateral*1e6 + size*(price - entry)
    signal diff;
    diff <== price - entry;
    signal sizeDiff;
    sizeDiff <== size * diff;
    signal eq6;
    eq6 <== collateral * 1000000 + sizeDiff;

    // Solvent iff equity >= notional * mmrBps / 1e4.
    // Cross-multiplied (no division):  eq6 * 1e4  >=  size * price * mmrBps
    signal lhs;
    lhs <== eq6 * 10000;
    signal sp;
    sp <== size * price;
    signal rhs;
    rhs <== sp * mmrBps;

    // Shift into positive domain so the range-checked comparator is valid even
    // when PnL is negative. OFFSET = 2^128 dominates any realistic demo value.
    var OFFSET = 340282366920938463463374607431768211456;
    component ge = GreaterEqThan(200);
    ge.in[0] <== lhs + OFFSET;
    ge.in[1] <== rhs + OFFSET;
    solvent <== ge.out;
}

component main {public [price, mmrBps]} = Margin();
