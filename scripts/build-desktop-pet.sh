#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p desktop-pet/DSHChanPet.app/Contents/MacOS
cp desktop-pet/Info.plist desktop-pet/DSHChanPet.app/Contents/Info.plist
clang -fobjc-arc -O2 -framework Cocoa -framework WebKit -mmacosx-version-min=12.0 \
  desktop-pet/main.m -o desktop-pet/DSHChanPet.app/Contents/MacOS/dsh-chan-pet
codesign --force --deep --sign - desktop-pet/DSHChanPet.app >/dev/null 2>&1 || true
echo "Built desktop-pet/DSHChanPet.app"
