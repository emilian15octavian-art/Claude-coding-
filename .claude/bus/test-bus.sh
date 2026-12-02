#!/usr/bin/env bash
# Deterministic test of the bus failover with stub CLIs on PATH (no AI, no network, real files untouched):
#  1. dry run picks claude and changes nothing
#  2. stub claude answers "429 ... usage limit ... try again at <time>" -> claude gets cooldown_until, the SAME task goes
#     to stub gemini, which succeeds; queue status done by gemini; supervisor STATE.md gets the micro-checkpoint; lint runs
#  3. second task while claude is still cooling: claude is skipped, gemini takes it
#  4. every CLI cooling -> exit 75, task back to pending, resume time in STATE.md
#  5. reset-time parsing (clock, relative, ISO, none -> +60 min)
#   bash .claude/bus/test-bus.sh
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
T="$(mktemp -d)"; RM="$(command -v rm)"; trap '"$RM" -rf "$T"' EXIT
NODE="$(command -v node)"
mkdir -p "$T/bin" "$T/sup" "$T/logs"
ln -s "$NODE" "$T/bin/node"
for c in bash timeout cat head mktemp dirname date grep; do p="$(command -v $c)" && ln -sf "$p" "$T/bin/$c"; done
cat > "$T/bin/claude" <<'EOF'
#!/bin/sh
echo "claude stub: $*" | head -c 200 > /dev/null
echo "API Error: 429 {\"type\":\"rate_limit_error\"} Claude usage limit reached. Try again at 23:45 UTC." >&2
exit 1
EOF
cat > "$T/bin/gemini" <<'EOF'
#!/bin/sh
# succeeds and records which task it received (the task id is inside the prompt)
printf '%s\n' "$2" | grep -o 'TASK [A-Z0-9]*' | head -1 >> "$STUB_RECORD"
echo "DONE stub-file.txt"
exit 0
EOF
printf '#!/bin/sh\necho lint-ran >> "$STUB_RECORD"\nexit 0\n' > "$T/bin/fake-lint"
chmod +x "$T/bin/"*
cat > "$T/queue.json" <<'EOF'
{ "tasks": [
  { "id": "B01", "title": "first atomic task", "files": ["a.txt"], "prompt": "x", "status": "pending" },
  { "id": "B02", "title": "second atomic task", "files": ["b.txt"], "prompt": "y", "status": "pending" },
  { "id": "B03", "title": "third atomic task", "files": ["c.txt"], "prompt": "z", "status": "pending" } ] }
EOF
printf '{ "clis": {} }\n' > "$T/health.json"
printf '# Supervisor STATE\n\n- **Objective:** test\n' > "$T/sup/STATE.md"
export PATH="$T/bin" BUS_QUEUE="$T/queue.json" BUS_HEALTH="$T/health.json" BUS_LOGDIR="$T/logs" BUS_NODE="$NODE" \
  SUPERVISOR_DIR="$T/sup" BUS_LINT_CMD="$T/bin/fake-lint" STUB_RECORD="$T/record" BUS_CLIS="claude gemini codex opencode aider ollama"
pass=0; fail=0
ok() { if eval "$2"; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }
j() { "$NODE" -e "const j=require('$1');console.log($2)"; }

out="$(bash "$HERE/runner.sh" --dry-run 2>&1)"; rc=$?
ok "dry run exits 0" '[ $rc = 0 ]'
ok "dry run picks claude for B01" 'echo "$out" | grep -q "would dispatch B01 to claude"'
ok "dry run leaves queue untouched" '[ "$(j "$T/queue.json" "j.tasks[0].status")" = pending ]'
ok "only installed CLIs listed (codex/opencode/aider/ollama skipped)" 'echo "$out" | grep -q "installed CLIs: claude gemini$"'

out="$(bash "$HERE/runner.sh" --once 2>&1)"; rc=$?; echo "$out" | sed 's/^/     | /'
ok "failover run exits 0" '[ $rc = 0 ]'
ok "claude marked cooling with parsed reset time" '[ "$(j "$T/health.json" "j.clis.claude.cooldown_until.slice(11,16)")" = 23:45 ] && [ "$(j "$T/health.json" "j.clis.claude.reason")" = ratelimit ]'
ok "same task B01 re-dispatched to gemini" '[ "$(head -1 "$T/record")" = "TASK B01" ]'
ok "B01 done by gemini" '[ "$(j "$T/queue.json" "j.tasks[0].status+\" \"+j.tasks[0].cli")" = "done gemini" ]'
ok "B01 history shows claude ratelimit then gemini ok" '[ "$(j "$T/queue.json" "j.tasks[0].history.map(h=>h.split(\" \").slice(1,3).join(\" \")).join(\"|\")")" = "dispatch claude|claude ratelimit|dispatch gemini|gemini ok|lint pass" ]'
ok "lint ran after the task" 'grep -q lint-ran "$T/record"'
ok "STATE.md micro-checkpoint written" 'grep -q "CURRENT_TASK: B01 first atomic task (done by gemini, lint pass)" "$T/sup/STATE.md" && grep -q "NEXT_STEP: B02 second atomic task" "$T/sup/STATE.md" && grep -q "KNOWN_TRAPS: claude until" "$T/sup/STATE.md"'
ok "SESSION_LOG.md line appended" 'grep -q "B01 first atomic task" "$T/sup/SESSION_LOG.md"'
ok "B02 still pending (--once)" '[ "$(j "$T/queue.json" "j.tasks[1].status")" = pending ]'

out="$(bash "$HERE/runner.sh" --task B02 2>&1)"; rc=$?
ok "cooling claude skipped, no second claude call" 'echo "$out" | grep -q "claude cooling, skip" && [ "$(j "$T/queue.json" "j.tasks[1].history.filter(h=>h.includes(\"claude\")).length")" = 0 ]'
ok "B02 done by gemini" '[ "$(j "$T/queue.json" "j.tasks[1].status+\" \"+j.tasks[1].cli")" = "done gemini" ]'
ok "checkpoint block replaced, not duplicated" '[ "$(grep -c "MICRO-CHECKPOINT -->" "$T/sup/STATE.md")" = 2 ]'

printf '#!/bin/sh\necho "Error: you have hit your usage limit" >&2\nexit 1\n' > "$T/bin/gemini"; chmod +x "$T/bin/gemini"
out="$(bash "$HERE/runner.sh" --once 2>&1)"; rc=$?
ok "all CLIs cooling -> exit 75" '[ $rc = 75 ]'
ok "B03 back to pending" '[ "$(j "$T/queue.json" "j.tasks[2].status")" = pending ]'
ok "gemini cooling +60 min (no reset time printed)" '[ "$(j "$T/health.json" "Math.round((Date.parse(j.clis.gemini.cooldown_until)-Date.now())/60000)")" -ge 59 ]'
ok "STATE.md has resume instruction" 'grep -q "NEXT_STEP: resume after .*runner.sh --once" "$T/sup/STATE.md"'

pr() { "$NODE" --input-type=module -e "import {parseReset} from '$HERE/bus.mjs'; const n=Date.parse('2026-11-27T12:00:00Z'); const r=parseReset(process.argv[1], n); console.log(r===null?'null':Math.round((r-n)/60000));" "$1"; }
ok "parse: retry after 120 seconds -> 2 min" '[ "$(pr "429 Too Many Requests, retry after 120 seconds")" = 2 ]'
ok "parse: try again in 3 hours -> 180 min" '[ "$(pr "rate limit: try again in 3 hours")" = 180 ]'
ok "parse: ISO reset -> 90 min" '[ "$(pr "limit resets at 2026-11-27T13:30:00Z")" = 90 ]'
ok "parse: 18:30 UTC -> 390 min" '[ "$(pr "try again at 18:30 UTC")" = 390 ]'
ok "parse: nothing -> null (+60 fallback)" '[ "$(pr "usage limit reached")" = null ]'
echo "bus test: $pass passed, $fail failed"
[ "$fail" = 0 ]
