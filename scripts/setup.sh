#!/usr/bin/env bash
# Compile the margin circuit and run the Groth16 trusted setup.
# One-off: produces build/margin_js/margin.wasm, build/margin_final.zkey and
# build/verification_key.json used by the prover (node + browser).
set -euo pipefail
cd "$(dirname "$0")/.."

CIRCOM="${CIRCOM:-$HOME/.cargo/bin/circom}"
SNARKJS="npx snarkjs"
PTAU_POWER=14
CURVE=bls12381   # match the on-chain Stellar groth16_verifier (BLS12-381 host fns)

mkdir -p build

echo "==> compiling circuit (-p $CURVE)"
"$CIRCOM" circuits/margin.circom --r1cs --wasm --sym -p "$CURVE" -o build -l node_modules

echo "==> powers of tau ($CURVE, 2^$PTAU_POWER)"
$SNARKJS powersoftau new "$CURVE" "$PTAU_POWER" build/pot_0.ptau -v
$SNARKJS powersoftau contribute build/pot_0.ptau build/pot_1.ptau --name="obscura-1" -v -e="obscura entropy one"
$SNARKJS powersoftau prepare phase2 build/pot_1.ptau build/pot_final.ptau -v

echo "==> groth16 setup"
$SNARKJS groth16 setup build/margin.r1cs build/pot_final.ptau build/margin_0.zkey
$SNARKJS zkey contribute build/margin_0.zkey build/margin_final.zkey --name="obscura-2" -v -e="obscura entropy two"
$SNARKJS zkey export verificationkey build/margin_final.zkey build/verification_key.json

echo "==> done. artifacts in build/"
