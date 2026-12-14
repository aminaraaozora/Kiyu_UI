#!/bin/sh
# The panel pulls new code on every restart but never installs dependencies.
# Install the one optional native module when it is missing; never block the boot.
if [ ! -d node_modules/@napi-rs/canvas ]; then
  echo "[deploy] installing @napi-rs/canvas"
  npm install @napi-rs/canvas --no-save --include=optional --no-audit --no-fund ||
    echo "[deploy] install failed, canvas cards will use the text fallback"
fi
