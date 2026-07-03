#!/usr/bin/env bash
# Run the full Obscura flow on testnet against the deployed contract:
# set price -> open -> prove solvency (on-chain ZK verify) -> crash price ->
# liquidate. Prints the real transaction links. Requires deploy_testnet.sh first.
set -euo pipefail
export PATH="$HOME/.cargo/bin:$PATH"
cd "$(dirname "$0")/.."
NET=${NETWORK:-testnet}
ID=${IDENTITY:-demokey}
CID=$(cat build/contract_id.txt)
ADDR=$(stellar keys address "$ID")

# split payload into per-call arg files
node -e "const p=require('./build/payload.json'),fs=require('fs');
fs.writeFileSync('build/proof_solvent.arg.json',JSON.stringify({a:p.solvent.a,b:p.solvent.b,c:p.solvent.c}));
fs.writeFileSync('build/sig_solvent.json',JSON.stringify(p.solvent.signals));
fs.writeFileSync('build/proof_liq.arg.json',JSON.stringify({a:p.liq.a,b:p.liq.b,c:p.liq.c}));
fs.writeFileSync('build/sig_liq.json',JSON.stringify(p.liq.signals));"
SP=$(node -p "require('./build/payload.json').solvent_price")
LP=$(node -p "require('./build/payload.json').liq_price")
COMMIT=$(node -p "require('./build/payload.json').commitment")

iv() { stellar contract invoke --id "$CID" --source "$ID" --network "$NET" -- "$@"; }

echo "==> set price (solvent) $SP"
iv set_price --price "$SP" >/dev/null
echo "==> open position (commitment only, size stays secret)"
iv open --owner "$ADDR" --commitment "$COMMIT" --collateral 1000000000 >/dev/null
echo "==> prove solvency (Groth16 verified on-chain)"
iv prove_solvent --owner "$ADDR" --proof-file-path build/proof_solvent.arg.json --pub_signals-file-path build/sig_solvent.json
echo "==> crash price to $LP"
iv set_price --price "$LP" >/dev/null
echo "==> liquidate (proof of solvent==0 required)"
iv liquidate --owner "$ADDR" --liquidator "$ADDR" --proof-file-path build/proof_liq.arg.json --pub_signals-file-path build/sig_liq.json
