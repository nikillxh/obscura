#!/usr/bin/env bash
# Simulate the on-chain ZK verification with --send=no: runs prove_solvent
# through the deployed contract and returns the result WITHOUT submitting a
# transaction (no fee, no state change). Requires deploy_testnet.sh first.
set -euo pipefail
export PATH="$HOME/.cargo/bin:$PATH"
cd "$(dirname "$0")/.."
NET=${NETWORK:-testnet}
ID=${IDENTITY:-demokey}
CID=$(cat build/contract_id.txt)
ADDR=$(stellar keys address "$ID")

node -e "const p=require('./build/payload.json'),fs=require('fs');
fs.writeFileSync('build/proof_solvent.arg.json',JSON.stringify({a:p.solvent.a,b:p.solvent.b,c:p.solvent.c}));
fs.writeFileSync('build/sig_solvent.json',JSON.stringify(p.solvent.signals));"
SP=$(node -p "require('./build/payload.json').solvent_price")
COMMIT=$(node -p "require('./build/payload.json').commitment")

# Cheap writes to make sure a matching position + oracle price exist.
stellar contract invoke --id "$CID" --source "$ID" --network "$NET" -- set_price --price "$SP" >/dev/null
stellar contract invoke --id "$CID" --source "$ID" --network "$NET" -- open --owner "$ADDR" --commitment "$COMMIT" --collateral 1000000000 >/dev/null

echo "==> simulating prove_solvent (--send=no, nothing submitted)"
stellar contract invoke --id "$CID" --source "$ID" --network "$NET" --send=no -- \
  prove_solvent --owner "$ADDR" --proof-file-path build/proof_solvent.arg.json --pub_signals-file-path build/sig_solvent.json
