#!/usr/bin/env bash
# Unattended runner wrapper (Linux/macOS/WSL). Cron (daily 03:17, repo at ~/Claude-coding-):
#   17 3 * * * cd "$HOME/Claude-coding-" && git pull -q && ./scripts/run-autonomous.sh --max-tasks 1 >> .claude/logs/cron.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .claude/logs
exec node scripts/run-autonomous.mjs "$@"
