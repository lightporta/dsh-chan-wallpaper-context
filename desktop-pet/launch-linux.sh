#!/usr/bin/env bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
unset ELECTRON_RUN_AS_NODE
export DSH_CHAN_PET_APP_DIR="$APP_DIR"

EXTRA_FLAGS=()
if [[ -n "${WAYLAND_DISPLAY:-}" && -n "${DISPLAY:-}" ]]; then
  EXTRA_FLAGS+=(--ozone-platform=x11)
fi

# Ubuntu 24.04+ restricts unprivileged user namespaces via AppArmor; when unpacked
# from a user tarball without root-owned setuid chrome-sandbox, pass --no-sandbox.
if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
  EXTRA_FLAGS+=(--no-sandbox)
elif [[ -f /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]] && \
     [[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" == "1" ]] && \
     [[ ! -u "$APP_DIR/runtime/chrome-sandbox" ]]; then
  EXTRA_FLAGS+=(--no-sandbox)
fi

DATA_DIR="${DSH_CHAN_PET_DATA_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/dsh-chan-wallpaper-context-pet}"

if [[ -x "$APP_DIR/runtime/electron" ]]; then
  exec "$APP_DIR/runtime/electron" ${EXTRA_FLAGS[@]+"${EXTRA_FLAGS[@]}"} "$APP_DIR/electron-main.cjs" "$@"
elif [[ -x "$DATA_DIR/electron/electron" ]]; then
  exec "$DATA_DIR/electron/electron" ${EXTRA_FLAGS[@]+"${EXTRA_FLAGS[@]}"} "$APP_DIR/electron-main.cjs" "$@"
elif command -v electron >/dev/null 2>&1; then
  exec electron ${EXTRA_FLAGS[@]+"${EXTRA_FLAGS[@]}"} "$APP_DIR/electron-main.cjs" "$@"
else
  echo "[dsh-chan-pet] Electron runtime not found. Run 'npx electron \"$APP_DIR/electron-main.cjs\"' or unpack the standalone Linux x64 release archive." >&2
  exit 1
fi
