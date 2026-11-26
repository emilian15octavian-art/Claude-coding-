#!/usr/bin/env python3
"""Zero-token verify gate (Stop hook): before a turn ends, lint the files changed but not yet committed (ESLint for
.js/.mjs, a syntax check for .py, JSON parse for .json). If something is broken, block the stop ONCE with the errors
so they get fixed (exit 2); `stop_hook_active` prevents loops. Clean or nothing changed: exit 0 silently."""
import json, os, subprocess, sys

try:
    data = json.load(sys.stdin)
except Exception:
    data = {}
if data.get("stop_hook_active"):
    sys.exit(0)
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
try:
    out = subprocess.run(["git", "-C", root, "status", "--porcelain"], capture_output=True, text=True, timeout=10).stdout
except Exception:
    sys.exit(0)
files = [l[3:].strip() for l in out.splitlines() if l[:2].strip() in ("M", "A", "??", "AM", "MM") and not l[3:].strip().endswith("/")]
files = [f for f in files if os.path.isfile(os.path.join(root, f)) and not f.startswith(("node_modules/", "dist/", "graphify-out/"))]
errors = []
js = [f for f in files if f.endswith((".js", ".mjs")) and not f.startswith(".claude/")]
if js:
    r = subprocess.run(["npx", "--no-install", "eslint", "--quiet", *js], cwd=root, capture_output=True, text=True, timeout=90)
    if r.returncode not in (0,) and r.stdout.strip():
        errors.append("ESLint:\n" + r.stdout.strip()[-1500:])
for f in files:
    p = os.path.join(root, f)
    if f.endswith(".py"):
        r = subprocess.run([sys.executable, "-m", "py_compile", p], capture_output=True, text=True)
        if r.returncode:
            errors.append(f"Python syntax: {r.stderr.strip()[-400:]}")
    elif f.endswith(".json"):
        try:
            json.load(open(p, encoding="utf8"))
        except Exception as e:
            errors.append(f"JSON: {f}: {e}")
if errors:
    print("Verify before stop: uncommitted changes are broken. Fix them (or revert) before finishing:\n" + "\n".join(errors), file=sys.stderr)
    sys.exit(2)
sys.exit(0)
