#!/usr/bin/env bash
# Compilación reproducible del motor AGPL (engine/ + vendor/postflop-solver).
# Requisitos: rustup target add wasm32-unknown-unknown
#             cargo install wasm-bindgen-cli --version 0.2.130 --locked
set -euo pipefail
cd "$(dirname "$0")/.."
(cd engine && cargo test --release && cargo build --release --target wasm32-unknown-unknown)
wasm-bindgen --target web --out-dir src/engine engine/target/wasm32-unknown-unknown/release/pokerlab_engine.wasm
cp src/engine/pokerlab_engine.js src/engine/pokerlab_engine.d.ts src/engine/pokerlab_engine_bg.wasm src/engine/pokerlab_engine_bg.wasm.d.ts public/engine/
node -e 'const fs=require("fs");fs.writeFileSync("src/engine/wasm-data.ts","export default \x27"+fs.readFileSync("src/engine/pokerlab_engine_bg.wasm").toString("base64")+"\x27;\n")'
sha256sum src/engine/pokerlab_engine_bg.wasm | tee docs/engine-wasm.sha256
