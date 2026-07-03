#!/usr/bin/env bash
# Build, deploy and initialise the Obscura contract on Stellar testnet.
# Writes the contract id to build/contract_id.txt and frontend/.env.
set -euo pipefail
export PATH="$HOME/.cargo/bin:$PATH"
cd "$(dirname "$0")/.."
NET=${NETWORK:-testnet}
ID=${IDENTITY:-demokey}

echo "==> identity: $ID ($NET)"
stellar keys generate "$ID" --network "$NET" --fund 2>/dev/null \
  || stellar keys fund "$ID" --network "$NET" 2>/dev/null || true

echo "==> build wasm"
(cd contracts/obscura && stellar contract build >/dev/null)
WASM=contracts/obscura/target/wasm32v1-none/release/obscura_contract.wasm

echo "==> generate CLI payload (VK + proofs) from the circuit"
(cd contracts/obscura && cargo test dump_payload -- --ignored --nocapture >/dev/null 2>&1)
node -e "const p=require('./build/payload.json');require('fs').writeFileSync('build/vk.json',JSON.stringify(p.vk))"

echo "==> deploy"
CID=$(stellar contract deploy --wasm "$WASM" --source "$ID" --network "$NET")
echo "$CID" > build/contract_id.txt
printf 'NEXT_PUBLIC_CONTRACT_ID=%s\nNEXT_PUBLIC_NETWORK=%s\nNEXT_PUBLIC_RPC_URL=%s\n' \
  "$CID" "$NET" "https://soroban-testnet.stellar.org" > frontend/.env.local

echo "==> init (store verification key on-chain)"
stellar contract invoke --id "$CID" --source "$ID" --network "$NET" -- init --vk-file-path build/vk.json >/dev/null

echo "deployed: $CID"
echo "explorer: https://stellar.expert/explorer/$NET/contract/$CID"
