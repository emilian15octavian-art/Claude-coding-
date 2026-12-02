#!/usr/bin/env bash
# Send ONE queued task to ONE named CLI and print its output (exit code = the CLI's exit code).
#   bash .claude/bus/dispatch.sh <claude|gemini|codex|opencode|aider|ollama> <TASK_ID> [--print-cmd]
# The prompt = the task (title, files, prompt, verification) + the supervisor STATE.md, so any CLI resumes with context.
# Tasks stay atomic: 1-3 files each. Keys come only from the environment of the CLI itself (never from this repo).
# Env: BUS_TIMEOUT (s, default 1800), BUS_CLAUDE_MODEL, BUS_OLLAMA_MODEL (default qwen2.5-coder:7b), SUPERVISOR_DIR.
# Flags for gemini/codex/opencode/aider/ollama follow their docs as remembered; they are not installed in the cloud
# container, so only the claude path and the stubbed failover are tested here.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${SUPERVISOR_ROOT:-${CLAUDE_PROJECT_DIR:-$(cd "$HERE/../.." && pwd)}}"
SUP="${SUPERVISOR_DIR:-$ROOT/.claude/supervisor}"
NODE="${BUS_NODE:-node}"
cli="${1:?usage: dispatch.sh <cli> <task-id> [--print-cmd]}"; id="${2:?task id}"; print="${3:-}"
b() { "$NODE" "$HERE/bus.mjs" "$@"; }

title="$(b get "$id" title)"; [ -n "$title" ] || { echo "dispatch: no task $id in queue" >&2; exit 64; }
files="$(b get "$id" files)"; body="$(b get "$id" prompt)"; verify="$(b get "$id" verification_cmd)"
allowed="$(b get "$id" allowed_tools)"; allowed="${allowed:-Read,Edit,Write,Glob,Grep,Bash(npm run check:*),Bash(git status*),Bash(git diff*)}"
prompt="You are one worker on a cooldown-proof task bus in the repo at $ROOT. Do exactly this one atomic task and stop.
TASK $id: $title
FILES (edit only these): ${files:-none listed}
DETAILS: ${body:-see title}
VERIFY: ${verify:-npm run check:lint}
Rules: read CLAUDE.md and .claude/supervisor/DECISIONS.md first; no pushes, no commits, no live-data writes; do not
print secrets. When done, reply with one line: DONE <files changed> or BLOCKED <reason>.
--- supervisor STATE.md ---
$(head -n 40 "$SUP/STATE.md" 2>/dev/null)"

case "$cli" in
  claude)   cmd=(claude -p "$prompt" --allowedTools "$allowed"); [ -n "${BUS_CLAUDE_MODEL:-}" ] && cmd+=(--model "$BUS_CLAUDE_MODEL") ;;
  gemini)   cmd=(gemini -p "$prompt" --approval-mode auto_edit) ;;
  codex)    cmd=(codex exec --sandbox workspace-write "$prompt") ;;
  opencode) cmd=(opencode run "$prompt") ;;
  # shellcheck disable=SC2206
  aider)    cmd=(aider --yes-always --no-auto-commits --message "$prompt" $files) ;;
  ollama)   cmd=(ollama run "${BUS_OLLAMA_MODEL:-qwen2.5-coder:7b}" "$prompt") ;;  # text only: output needs review
  *) echo "dispatch: unknown CLI $cli" >&2; exit 64 ;;
esac
if [ "$print" = "--print-cmd" ]; then printf '%s ' "${cmd[0]}" "${cmd[@]:1:1}"; echo "<prompt ${#prompt} chars> …"; exit 0; fi
command -v "$cli" >/dev/null 2>&1 || { echo "dispatch: $cli not installed" >&2; exit 127; }
cd "$ROOT" || exit 1
if command -v timeout >/dev/null 2>&1; then timeout "${BUS_TIMEOUT:-1800}" "${cmd[@]}" </dev/null; else "${cmd[@]}" </dev/null; fi
