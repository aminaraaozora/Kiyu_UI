#!/bin/sh
# The panel pulls new code on every restart but never installs dependencies.
# Install them once per dependency change; a network hiccup must not stop the bot.
if [ ! -d node_modules/@napi-rs/canvas ]; then
  echo "[deploy] installing dependencies"
  npm install --omit=dev --include=optional --no-audit --no-fund || echo "[deploy] npm install failed, continuing"
fi
