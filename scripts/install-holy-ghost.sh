#!/usr/bin/env bash
# Install the Holy Ghost agent + shield into $HOME/.claude and, with --project DIR, into DIR/.claude.
#   bash scripts/install-holy-ghost.sh [--dry-run] [--project DIR]
# Idempotent: unchanged files are left alone, a differing file is backed up (.bak-<time>) before it is updated, and
# settings.json is merged (never overwritten) by scripts/tools/merge-claude-settings.mjs, which writes its own backup first.
# Needs node. The PowerShell twin is scripts/install-holy-ghost.ps1 (same steps, same output words).
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DRY=0; PROJECT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --project) shift; PROJECT="${1:?--project needs a folder}" ;;
    -h|--help) sed -n 2,7p "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 1 ;;
  esac
  shift
done
command -v node >/dev/null 2>&1 || { echo "node is required (it merges settings.json)" >&2; exit 1; }
FILES="agents/holy-ghost.md shield/scan-threat.mjs shield/test-shield.mjs shield/settings-snippet.json shield/cyber-resources.json shield/quarantine/.gitignore"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
changes=0

copy_file() { # src dst
  local src="$1" dst="$2"
  if [ -f "$dst" ] && cmp -s "$src" "$dst"; then echo "unchanged $dst"; return; fi
  changes=$((changes + 1))
  if [ "$DRY" = 1 ]; then echo "would copy $dst"; return; fi
  mkdir -p "$(dirname "$dst")"
  if [ -f "$dst" ]; then cp "$dst" "$dst.bak-$STAMP"; echo "backup $dst.bak-$STAMP"; fi
  cp "$src" "$dst"; echo "copied $dst"
}

install_to() { # claude-dir base-expression-for-hook-commands
  local dir="$1" base="$2" f tmp flag=()
  echo "== $dir"
  for f in $FILES; do copy_file "$SRC/.claude/$f" "$dir/$f"; done
  tmp="$(mktemp)"
  sed "s|__BASE__|$base|g" "$SRC/.claude/shield/settings-snippet.json" > "$tmp"
  if [ "$DRY" = 1 ]; then flag=(--dry-run); fi
  node "$SRC/scripts/tools/merge-claude-settings.mjs" "$dir/settings.json" "$tmp" ${flag[@]+"${flag[@]}"} > "$tmp.out"
  cat "$tmp.out"
  if grep -qE '^(would add|added) ' "$tmp.out"; then changes=$((changes + 1)); fi
  rm -f "$tmp" "$tmp.out"
}

install_to "${HOME:?HOME is not set}/.claude" '$HOME/.claude'
if [ -n "$PROJECT" ]; then install_to "$(cd "$PROJECT" && pwd)/.claude" '$CLAUDE_PROJECT_DIR/.claude'; fi
if [ "$changes" = 0 ]; then echo "nothing to change"; elif [ "$DRY" = 1 ]; then echo "dry run: $changes change(s) pending"; else echo "done: $changes change(s)"; fi
