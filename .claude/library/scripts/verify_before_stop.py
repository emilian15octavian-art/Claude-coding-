#!/usr/bin/env python3
"""Zero-token verify gate (Stop hook, run by .claude/supervisor/hooks/ledger.mjs). Before a turn ends it checks the work
that is not on production yet (commits not on <remote>/main + uncommitted + untracked):
  1. .claude/supervisor/run-supervisor.mjs: anti-sabotage scan of added lines, changed-file lint (ESLint, `node --check`
     for .claude/ scripts too), check:worker when worker/ changed;
  2. here: a syntax check for changed .py files and a parse of changed .json files.
Broken -> exit 2 with the errors on stderr. The retry cap (6 blocks, reset on a pass or a new user prompt) lives in
ledger.mjs, so this script blocks every time something is broken (no single-block `stop_hook_active` escape).
Missing tooling is reported, not passed silently. Stays under 60 s."""
import json, os, shutil, subprocess, sys

try:
    data = json.load(sys.stdin)
except ValueError:
    data = {}
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
errors = []


def git(*args):
    return subprocess.run(["git", "-C", root, *args], capture_output=True, timeout=10).stdout.decode("utf8", "replace")


try:
    if subprocess.run(["git", "-C", root, "rev-parse", "--git-dir"], capture_output=True, timeout=10).returncode:
        sys.exit(0)  # not a repository: nothing to verify
except (OSError, subprocess.TimeoutExpired) as e:
    print(f"Verify before stop: git unavailable ({e}); cannot check the work", file=sys.stderr)
    sys.exit(2)

# 1. supervisor (scan + lint + worker)
sup = os.path.join(root, ".claude/supervisor/run-supervisor.mjs")
if os.path.isfile(sup):
    node = shutil.which("node")
    if not node:
        errors.append("node is not installed: the supervisor scan and lint could not run")
    else:
        try:
            r = subprocess.run([node, sup, "--root", root], capture_output=True, text=True, timeout=58)
            if r.returncode == 2:
                errors.append(r.stderr.strip()[-3000:])
            elif r.returncode != 0:
                errors.append(f"supervisor crashed (exit {r.returncode}):\n{r.stderr.strip()[-800:]}")
            elif r.stderr.strip():
                print(r.stderr.strip(), file=sys.stderr)  # notes only
        except subprocess.TimeoutExpired:
            errors.append("supervisor did not finish within 58 s; run `node .claude/supervisor/run-supervisor.mjs` and fix what it reports")

# 2. python / json files changed since the merge-base with main (or uncommitted)
base = "HEAD"
for ref in ("gitlab/main", "origin/main", "codeberg/main"):
    mb = git("merge-base", "HEAD", ref).strip()
    if mb:
        base = mb
        break
names = set(git("diff", "--name-only", "--diff-filter=d", base, "--").split("\n"))
names |= set(git("ls-files", "--others", "--exclude-standard").split("\n"))
skip = ("node_modules/", "dist/", "graphify-out/", ".venv/", ".astro/")
files = sorted(f for f in names if f and not f.startswith(skip) and os.path.isfile(os.path.join(root, f)))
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
        errors.append(f"Python syntax check timed out: {f}")
    except (ValueError, OSError) as e:
        errors.append(f"{'JSON' if f.endswith('.json') else 'File'}: {f}: {e}")
if errors:
    print("Verify before stop: the work not yet on main is broken. Fix it (or revert) before finishing:\n" + "\n".join(errors), file=sys.stderr)
    sys.exit(2)
sys.exit(0)
