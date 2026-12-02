#!/usr/bin/env bash
# Supervisor hook wrapper (see ledger.mjs "snapshot"). Reads the hook JSON on stdin. Never fails the session on its own errors.
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null 2>&1 || exit 0
node "$DIR/ledger.mjs" snapshot
