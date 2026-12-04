#!/usr/bin/env bash
# integrity-check.sh [base]: gate before ticking a TASKS.md box or committing.
# 1. scans ADDED lines (vs base, default HEAD + staged + unstaged) for forbidden shortcuts:
#    TODO/FIXME/XXX, "not implemented", @ts-ignore/@ts-nocheck, `as any`, empty catch blocks, test .skip/.only/xit,
#    eslint-disable; Markdown/plans/TASKS.md are exempt (they may describe TODOs), and so is this script.
# 2. runs build + lint + the checks that match the changed files.
# Exit 0 = clean. Never edit this file to make a change pass.
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
BASE="${1:-HEAD}"
fail=0; say() { printf '%s\n' "$*"; }
files=$( { git diff --name-only "$BASE"; git diff --name-only --cached; git ls-files --others --exclude-standard; } | sort -u | grep -Ev '\.(md|txt)$|^docs/|^\.claude/supervisor/|^\.claude/tools/integrity-check\.sh$|^package-lock\.json$|^graphify-out/' || true)
added=$( { git diff -U0 "$BASE" -- $files; git diff -U0 --cached -- $files; for f in $(git ls-files --others --exclude-standard -- $files); do sed 's/^/+/' "$f"; done; } 2>/dev/null | grep -E '^\+[^+]' || true)
check() { local name="$1" re="$2"; local hits; hits=$(printf '%s\n' "$added" | grep -nE "$re" | head -5); if [ -n "$hits" ]; then say "❌ $name:"; printf '%s\n' "$hits" | cut -c1-160; fail=1; fi; }
check "TODO/FIXME placeholders" '\b(TODO|FIXME|XXX)\b'
check "not-implemented stubs" '[Nn]ot (yet )?implemented'
check "type-check silencing" '@ts-(ignore|nocheck)|\bas any\b'
check "empty catch (swallowed error)" 'catch *(\([^)]*\))? *\{ *\}'
check "skipped or focused tests" '\b(test|it|describe)\.(skip|only)\(|\bx(it|describe)\('
check "lint silencing" 'eslint-disable'
[ $fail = 0 ] && say "✅ no forbidden shortcuts in added lines"

run() { say "▶ $*"; if ! "$@" > /tmp/integrity-last.log 2>&1; then say "❌ $* failed (tail):"; tail -15 /tmp/integrity-last.log; fail=1; else say "✅ $*"; fi; }
changed_all=$( { git diff --name-only "$BASE"; git diff --name-only --cached; git ls-files --others --exclude-standard; } | sort -u)
if printf '%s\n' "$changed_all" | grep -qE '^(src|public|scripts|worker|astro\.config|package\.json)'; then run npm run build; fi
if printf '%s\n' "$changed_all" | grep -qE '^src/.*\.(ts|astro)$'; then run npx astro check; fi  # the full check type-checks; catch it here too
run npm run check:lint
printf '%s\n' "$changed_all" | grep -q '^worker/' && { run npm run check:worker; run npm run check:rules; }
printf '%s\n' "$changed_all" | grep -q '^public/admin/' && run npm run check:admin
printf '%s\n' "$changed_all" | grep -q '^public/play/' && run npm run check:play
printf '%s\n' "$changed_all" | grep -qE '^src/' && { run npm run check:html; run npm run check:i18n; }
printf '%s\n' "$changed_all" | grep -qE '^(src|public)/' && run npm run check:security
printf '%s\n' "$changed_all" | grep -q '^\.claude/hooks/' && run node .claude/hooks/test-hooks.mjs
[ $fail = 0 ] && say "✅ integrity gate passed" || say "❌ integrity gate FAILED: fix the root cause (never weaken a test or this gate)"
exit $fail
