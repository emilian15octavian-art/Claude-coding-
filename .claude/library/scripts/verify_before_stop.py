#!/usr/bin/env python3
"""Zero-token verify gate (Stop hook): before a turn ends, lint the files changed but not yet committed (ESLint for
.js/.mjs outside .claude/, a syntax check for .py, JSON parse for .json). If something is broken, block the stop ONCE
with the errors so they get fixed (exit 2); `stop_hook_active` prevents loops. Clean, nothing changed, or the tooling
itself is unavailable/slow: exit 0 (never traps the session)."""
import json, os, subprocess, sys

try:
    data = json.load(sys.stdin)
except Exception:
    data = {}
if data.get("stop_hook_active"):
    sys.exit(0)
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
try:
    raw = subprocess.run(["git", "-C", root, "status", "--porcelain", "-z"], capture_output=True, timeout=10).stdout.decode("utf8", "replace")
except Exception:
    sys.exit(0)
files, entries, i = [], raw.split("\0"), 0
while i < len(entries):
    e = entries[i]
    if len(e) > 3:
        status, name = e[:2], e[3:]
        if status[0] in "RC":  # renames/copies: the next entry is the old path
            i += 1
        if status.strip() != "D":
            files.append(name)
    i += 1
skip = ("node_modules/", "dist/", "graphify-out/", ".venv/")
files = [f for f in files if not f.startswith(skip) and os.path.isfile(os.path.join(root, f))]
errors = []
js = [f for f in files if f.endswith((".js", ".mjs")) and not f.startswith(".claude/")]
if js:
    try:
        r = subprocess.run(["npx", "--no-install", "eslint", "--quiet", *js], cwd=root, capture_output=True, text=True, timeout=90)
        if r.returncode == 1 and r.stdout.strip():
            errors.append("ESLint:\n" + r.stdout.strip()[-1500:])
    except (subprocess.TimeoutExpired, OSError):
        pass  # lint unavailable or slow: do not block the session
for f in files:
    p = os.path.join(root, f)
    try:
        if f.endswith(".py"):
            r = subprocess.run([sys.executable, "-m", "py_compile", p], capture_output=True, text=True, timeout=20)
            if r.returncode:
                errors.append(f"Python syntax: {r.stderr.strip()[-400:]}")
        elif f.endswith(".json"):
            with open(p, encoding="utf8") as fh:
                json.load(fh)
    except subprocess.TimeoutExpired:
        pass
    except (ValueError, OSError) as e:
        errors.append(f"{'JSON' if f.endswith('.json') else 'File'}: {f}: {e}")
if errors:
    print("Verify before stop: uncommitted changes are broken. Fix them (or revert) before finishing:\n" + "\n".join(errors), file=sys.stderr)
    sys.exit(2)
sys.exit(0)
