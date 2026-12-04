#!/usr/bin/env bash
# Release gate in one call: npm run check (all checks) + npm run hive:sim on a clean copy of a commit.
# Prints only the verdict lines (token-cheap). Usage: bash .claude/tools/release-gate.sh [commit] (default: pushed branch head)
set -u
REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
WT="${RELEASE_WT:-${TMPDIR:-/tmp}/bd316-release-gate}"
REV="${1:-}"
cd "$REPO" || exit 2
git fetch -q gitlab ccr-31f08bec-3on9cf || { echo "GATE: fetch failed"; exit 2; }
[ -z "$REV" ] && REV="$(git rev-parse FETCH_HEAD)"
[ -d "$WT/.git" ] || [ -f "$WT/.git" ] || git worktree add -q --detach "$WT" "$REV" || { echo "GATE: worktree failed"; exit 2; }
cd "$WT" || exit 2
git checkout -q --force --detach "$REV" && git clean -qfd -e node_modules -e .venv || { echo "GATE: checkout failed"; exit 2; }
SHORT="$(git rev-parse --short HEAD)"
if ! cmp -s package-lock.json node_modules/.gate-lock 2>/dev/null; then  # reinstall only when the lockfile changed
  npm ci --ignore-scripts --no-audit --no-fund >"$WT.ci.log" 2>&1 || { echo "GATE $SHORT: npm ci failed (see $WT.ci.log)"; exit 1; }
  cp package-lock.json node_modules/.gate-lock
fi
npm run check >"$WT.check.log" 2>&1; C=$?
npm run hive:sim >"$WT.sim.log" 2>&1; S=$?
echo "GATE $SHORT: check exit $C · sim exit $S"
grep -E "checks passed|^## ❌" "$WT.check.log" | tail -6
grep -E "^- " "$WT.check.log" | grep -v "How to fix" | head -8
tail -1 "$WT.sim.log"
echo "logs: $WT.check.log $WT.sim.log"
[ $C -eq 0 ] && [ $S -eq 0 ]
