#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p desktop-pet/DSHChanPet.app/Contents/MacOS
cp desktop-pet/Info.plist desktop-pet/DSHChanPet.app/Contents/Info.plist
TARGET_ARCH="${1:-${DSH_CHAN_PET_ARCH:-host}}"
case "$TARGET_ARCH" in
  universal) ARCH_FLAGS=(-arch arm64 -arch x86_64) ;;
  arm64) ARCH_FLAGS=(-arch arm64) ;;
  x64|x86_64) ARCH_FLAGS=(-arch x86_64) ;;
  host) ARCH_FLAGS=(-arch "$(uname -m)") ;;
  *) echo "Unsupported macOS pet architecture: $TARGET_ARCH" >&2; exit 2 ;;
esac
clang -fobjc-arc -O2 -framework Cocoa -framework WebKit -mmacosx-version-min=12.0 \
  "${ARCH_FLAGS[@]}" \
  desktop-pet/main.m -o desktop-pet/DSHChanPet.app/Contents/MacOS/dsh-chan-pet
codesign --force --deep --sign - desktop-pet/DSHChanPet.app >/dev/null 2>&1 || true
echo "Built desktop-pet/DSHChanPet.app ($TARGET_ARCH)"
