#!/usr/bin/env bash
# Install career-ops (MIT, https://github.com/career-ops-hq/career-ops) at the vetted commit, OUTSIDE this public repo.
# Usage: setup_career_ops.sh TARGET_DIR [PRIVATE_SETUP.tgz]
set -euo pipefail
PIN=d79b37da5f00fabd13ec721d2eace595b27e5320
target=$(realpath -m "${1:?target folder needed}")
setup=${2:+$(realpath "$2")}
[ -z "$setup" ] || [ -f "$setup" ] || { echo "Refused: no such file $setup" >&2; exit 1; }
repo=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel)
case "$target/" in "$repo"/*) echo "Refused: career-ops will hold private data, keep it outside this public repo." >&2; exit 1;; esac
[ -e "$target" ] && { echo "Refused: $target already exists." >&2; exit 1; }
mkdir -p "$target"; cd "$target"
git init -q
git remote add origin https://github.com/career-ops-hq/career-ops.git
git fetch -q --depth 1 origin "$PIN"
git checkout -q FETCH_HEAD
# --ignore-scripts: its postinstall downloads a browser; cloud sessions already have one.
npm install --ignore-scripts --no-audit --no-fund --silent
if [ -n "$setup" ]; then tar xzf "$setup"; fi
echo "career-ops ready in $target ($(git rev-parse --short HEAD))"
echo "Cloud sessions: export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium"
