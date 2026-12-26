#!/usr/bin/env bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
unset ELECTRON_RUN_AS_NODE
export DSH_CHAN_PET_APP_DIR="$APP_DIR"

EXTRA_FLAGS=()
if [[ -n "${WAYLAND_DISPLAY:-}" && -n "${DISPLAY:-}" ]]; then
  EXTRA_FLAGS+=(--ozone-platform=x11)
fi

DATA_DIR="${DSH_CHAN_PET_DATA_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/dsh-chan-wallpaper-context-pet}"

if [[ -x "$APP_DIR/runtime/electron" ]]; then
  exec "$APP_DIR/runtime/electron" "${EXTRA_FLAGS[@]}" "$APP_DIR/electron-main.cjs"
elif [[ -x "$DATA_DIR/electron/electron" ]]; then
  exec "$DATA_DIR/electron/electron" "${EXTRA_FLAGS[@]}" "$APP_DIR/electron-main.cjs"
elif command -v electron >/dev/null 2>&1; then
  exec electron "${EXTRA_FLAGS[@]}" "$APP_DIR/electron-main.cjs"
else
  echo "[dsh-chan-pet] Electron runtime not found. Run 'npx electron \"$APP_DIR/electron-main.cjs\"' or download dsh-chan-pet-linux-x64.tar.gz from GitHub Releases." >&2
  exit 1
fi
