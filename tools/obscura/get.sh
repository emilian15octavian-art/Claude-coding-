#!/usr/bin/env bash
# Fetches Obscura (standard build, no stealth) and refuses it unless it is exactly the file we tested.
set -euo pipefail
V=v0.2.9 SUM=c96b3997f6a9993b113d3f680d4c0799583dace51bc6329803b34d9ec9c71b25
D="${1:-$HOME/.local/share/obscura}"; mkdir -p "$D"; T="$(mktemp)"; trap 'rm -f "$T"' EXIT
curl -fsSL -o "$T" "https://github.com/h4ckf0r0day/obscura/releases/download/$V/obscura-x86_64-linux.tar.gz"
echo "$SUM  $T" | sha256sum -c --quiet || { echo "Wrong checksum: not installed"; exit 1; }
tar -xzf "$T" -C "$D"; "$D/obscura" --version; echo "Use: $D/obscura fetch --obey-robots <url> --dump markdown"
