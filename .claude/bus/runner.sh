#!/usr/bin/env bash
# Cooldown-proof task runner: takes atomic tasks (1-3 files) from queue.json and sends each through a provider waterfall.
#   bash .claude/bus/runner.sh [--once] [--dry-run] [--task ID]
# Waterfall (BUS_CLIS, default): claude gemini codex opencode aider ollama. Missing CLIs are skipped (command -v).
# A CLI whose output shows a rate limit (429/529, rate limit, usage limit, cooldown, try again at) or that exits
# non-zero gets cooldown_until in health.json (reset time parsed from its output, else +60 min; other failures +15)
# and the SAME task goes to the next free CLI at once. Each CLI is tried at most once per task per run, no sleeps,
# no tight retry loops. If every CLI is cooling, the task goes back to pending and the runner exits 75 with the resume
# time written to the supervisor STATE.md.
# After every task: micro-checkpoint in .claude/supervisor/STATE.md (CURRENT_TASK, DONE_FILES, NEXT_STEP, KNOWN_TRAPS)
# + a SESSION_LOG.md line, then `npm run check:lint` (BUS_LINT_CMD overrides, for tests).
# Test/dry mode: --dry-run prints the chosen CLI and command without running anything or changing files.
# Env overrides: BUS_QUEUE, BUS_HEALTH, BUS_LOGDIR, BUS_NODE, SUPERVISOR_DIR, SUPERVISOR_ROOT, SUPERVISOR_RUNTIME.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${SUPERVISOR_ROOT:-${CLAUDE_PROJECT_DIR:-$(cd "$HERE/../.." && pwd)}}"
export SUPERVISOR_ROOT="$ROOT"
NODE="${BUS_NODE:-$(command -v node)}"; export BUS_NODE="$NODE"
LOGDIR="${BUS_LOGDIR:-$ROOT/.claude/runtime/bus}"; mkdir -p "$LOGDIR"
CLIS="${BUS_CLIS:-claude gemini codex opencode aider ollama}"
LINT="${BUS_LINT_CMD:-npm run -s check:lint}"
once=0; dry=0; only=""
while [ $# -gt 0 ]; do case "$1" in --once) once=1 ;; --dry-run) dry=1 ;; --task) only="$2"; shift ;; *) echo "unknown arg $1" >&2; exit 64 ;; esac; shift; done
b() { "$NODE" "$HERE/bus.mjs" "$@"; }
checkpoint() { CP_TASK="$1" CP_FILES="$2" CP_NEXT="$3" CP_TRAPS="$4" "$NODE" "$HERE/../supervisor/hooks/ledger.mjs" checkpoint; }

installed=""; for c in $CLIS; do command -v "$c" >/dev/null 2>&1 && installed="$installed $c"; done
echo "bus: installed CLIs:${installed:- none}"
[ -n "$installed" ] || { echo "bus: no CLI installed from: $CLIS" >&2; exit 69; }

while :; do
  id="$(b pick "$only")"
  [ -n "$id" ] || { echo "bus: queue empty"; break; }
  status="$(b get "$id" status)"
  if [ -n "$only" ] && [ "$status" != "pending" ] && [ "$status" != "in_progress" ]; then echo "bus: $id is $status"; break; fi
  title="$(b get "$id" title)"; files="$(b get "$id" files)"
  echo "bus: task $id: $title"
  result=""; used=""
  for cli in $installed; do
    if ! b free "$cli"; then echo "bus:   $cli cooling, skip"; continue; fi
    if [ "$dry" = 1 ]; then echo "bus:   would dispatch $id to $cli: $(bash "$HERE/dispatch.sh" "$cli" "$id" --print-cmd)"; result=dry; used="$cli"; break; fi
    b set "$id" status=in_progress cli="$cli" attempts=1 "history=dispatch $cli"
    log="$LOGDIR/$id-$cli.log"
    bash "$HERE/dispatch.sh" "$cli" "$id" >"$log" 2>&1; rc=$?
    kind="$(b classify "$log" "$rc")"
    if [ "$kind" = ok ]; then result=ok; used="$cli"; b set "$id" "history=$cli ok (exit 0)"; break; fi
    until="$(b cooldown "$cli" "$log" "$rc")"
    echo "bus:   $cli $kind (exit $rc), cooling until $until -> next CLI, same task"
    b set "$id" "history=$cli $kind exit $rc, cooldown_until $until"
  done
  if [ "$dry" = 1 ]; then [ -n "$result" ] || echo "bus:   every CLI is cooling (dry run)"; break; fi
  traps="$(b cooling)"
  if [ "$result" = ok ]; then
    st=done; [ "$used" = ollama ] && st=needs_review
    b set "$id" status="$st"
    lint_out="$LOGDIR/$id-lint.log"
    if (cd "$ROOT" && $LINT) >"$lint_out" 2>&1; then lint=pass; else lint=FAIL; fi
    b set "$id" lint="$lint" "history=lint $lint"
    [ "$lint" = FAIL ] && traps="${traps:+$traps; }check:lint failed after $id (see $lint_out)"
    checkpoint "$id $title ($st by $used, lint $lint)" "${files:--}" "$(b next-title "$id")" "${traps:--}"
    echo "bus: $id $st by $used, lint $lint"
  else
    earliest="$(b earliest)"
    b set "$id" status=pending "history=all CLIs cooling; resume after ${earliest:-?}"
    checkpoint "$id $title (waiting: every CLI cooling)" "-" "resume after ${earliest:-?}: bash .claude/bus/runner.sh --once" "${traps:--}"
    echo "bus: every CLI is cooling; resume after ${earliest:-?}" >&2
    exit 75
  fi
  { [ "$once" = 1 ] || [ -n "$only" ]; } && break
done
exit 0
