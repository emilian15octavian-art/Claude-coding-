#!/usr/bin/env bash
# After a push to main: wait until /version.json shows the commit, then merge watcher + route smoke + live audit.
# Prints a short verdict only. Usage: bash .claude/tools/post-deploy.sh <short-commit> [extra paths...]
set -u
SHORT="${1:?commit}"; shift
B=https://claude-coding.bleedingdebts316.workers.dev
REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
for i in $(seq 1 30); do curl -s "$B/version.json" | grep -q "\"short\":\"$SHORT\"" && break; sleep 60; done
curl -s "$B/version.json" | grep -q "\"short\":\"$SHORT\"" || { echo "DEPLOY $SHORT: not live after 30 min"; exit 1; }
echo "DEPLOY $SHORT: live"
curl -s -X POST "$B/api/fans/admin/merge-watch" -H 'Content-Type: application/json' -d '{}' \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const d=JSON.parse(s);console.log("merge-watch:",d.summary,"problems:",JSON.stringify(d.problems||[]))}catch{console.log("merge-watch: unreadable answer")}})'
bad=0; for p in / /en/ /admin/ /palace/ /play/ /health.json "$@"; do c=$(curl -s -o /dev/null -w '%{http_code}' "$B$p"); [ "$c" = 200 ] || { echo "route $p -> $c"; bad=1; }; done
[ $bad = 0 ] && echo "routes: all 200"
(cd "$REPO" && node scripts/tools/live-audit.mjs 2>&1 | tail -2)
