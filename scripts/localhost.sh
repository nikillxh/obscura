#!/usr/bin/env bash
# Run Obscura locally: copy the circuit artifacts into the frontend and start
# the Next.js dev server (proving happens in the browser).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f build/margin_final.zkey ] || { echo "run 'npm run setup' first to build the circuit"; exit 1; }
mkdir -p frontend/public/zk
cp build/margin_js/margin.wasm build/margin_final.zkey build/verification_key.json frontend/public/zk/
cd frontend
[ -d node_modules ] || npm install
echo "==> http://localhost:3000"
npm run dev
