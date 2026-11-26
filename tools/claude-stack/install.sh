#!/usr/bin/env bash
# One-time setup of the token-economy + failover stack on YOUR machine (macOS / Linux / WSL).
#   bash tools/claude-stack/install.sh
# 1. rtk (rtk-ai/rtk): compresses git/test/build output before it reaches Claude (hook in ~/.claude/settings.json)
# 2. token-saving rules in ~/.claude/CLAUDE.md
# 3. claude-code-router (npm @musistudio/claude-code-router): local gateway on 127.0.0.1:3456 with fallback chain
# 4. `claude-auto` shell function in ~/.bashrc / ~/.zshrc
# Audited in SECURITY_AUDIT.md. Re-running is safe (each step checks first).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RTK_VERSION="${RTK_VERSION:-v0.49.0}"
CCR_VERSION="${CCR_VERSION:-3.1.6}"

echo "== rtk"
if ! command -v rtk >/dev/null && [ ! -x "$HOME/.local/bin/rtk" ]; then
  if command -v brew >/dev/null; then brew install rtk
  else tmp="$(mktemp -d)"; curl -fsSL "https://raw.githubusercontent.com/rtk-ai/rtk/${RTK_VERSION}/install.sh" -o "$tmp/install.sh"; RTK_VERSION="$RTK_VERSION" sh "$tmp/install.sh"; fi  # verifies checksums.txt
fi
export PATH="$HOME/.local/bin:$PATH"
rtk --version
rtk init -g --auto-patch --no-trust-filters < /dev/null | tail -3

echo "== token rules (~/.claude/CLAUDE.md)"
mkdir -p "$HOME/.claude"; touch "$HOME/.claude/CLAUDE.md"
grep -q "## Token economy" "$HOME/.claude/CLAUDE.md" || cat "$DIR/token-rules.md" >> "$HOME/.claude/CLAUDE.md"

echo "== claude-code-router"
node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' || { echo "Node.js 22+ needed for claude-code-router"; exit 1; }
command -v ccr >/dev/null || npm install -g "@musistudio/claude-code-router@${CCR_VERSION}"
ccr start --no-open >/dev/null 2>&1 || true; sleep 2; ccr stop >/dev/null 2>&1 || true   # creates the config database

echo "== shell function"
line="source \"$DIR/claude-auto.sh\""
for rc in "$HOME/.bashrc" "$HOME/.zshrc"; do [ -f "$rc" ] || continue; grep -qF "$line" "$rc" || printf '\n# claude-auto: Claude Code via local failover gateway\n%s\n' "$line" >> "$rc"; done
# shellcheck disable=SC1090
source "$DIR/claude-auto.sh"
claude-auto-sync || true
claude-auto-status
echo "Done. Open a new terminal and run: claude-auto"
