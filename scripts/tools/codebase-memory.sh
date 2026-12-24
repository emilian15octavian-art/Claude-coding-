#!/usr/bin/env bash
# Code map for Claude sessions (DIP, 24 Dec 2026): codebase-memory-mcp v0.13.0 (MIT, DeusData), replaces graphify.
# Downloads the pinned Linux release into ~/.local/bin and checks its SHA-256 (same pin as the brain repo's
# pc-brain/codebase-memory.json). Never runs the tool's own `install` command (it writes hooks into every agent).
# usage: bash scripts/tools/codebase-memory.sh            install if missing, then index this repo
set -euo pipefail
VER=v0.13.0
FILE=codebase-memory-mcp-linux-amd64-portable.tar.gz
SHA=1d5faa15a19db9237fc5ccba5820f9c8c097b9e5001e28e99df7af98614c7681
BIN="$HOME/.local/bin/codebase-memory-mcp"
if ! "$BIN" --version 2>/dev/null | grep -q "${VER#v}"; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  curl -fsSL -m 180 -o "$tmp/$FILE" "https://github.com/DeusData/codebase-memory-mcp/releases/download/$VER/$FILE"
  echo "$SHA  $tmp/$FILE" | sha256sum -c --quiet -
  tar -xzf "$tmp/$FILE" -C "$tmp" codebase-memory-mcp
  mkdir -p "$(dirname "$BIN")" && install -m 0755 "$tmp/codebase-memory-mcp" "$BIN"
fi
"$BIN" config set install_hooks false >/dev/null
"$BIN" config set ui_enabled false >/dev/null
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
"$BIN" cli --quiet index_repository "{\"repo_path\":\"$repo\"}" >/dev/null
echo "codebase-memory-mcp $("$BIN" --version | awk '{print $2}') ready; project indexed: $repo"
