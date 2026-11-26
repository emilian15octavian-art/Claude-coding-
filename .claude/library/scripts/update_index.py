#!/usr/bin/env python3
"""Zero-token bookkeeping (PostToolUse on Write|Edit): rebuilds .claude/library/INDEX.md from scratch whenever a
skill, library file or scripts/tools script is edited - every .claude/skills/*/SKILL.md, every file in
.claude/library/ (not INDEX.md, not caches) and every scripts/tools/* script - so new, renamed and deleted files are
always right. Atomic write (temp file + rename). Never fails the tool call (always exit 0)."""
import json, os, re, sys, datetime, tempfile

try:
    data = json.load(sys.stdin)
except Exception:
    data = {}
path = (data.get("tool_input") or {}).get("file_path") or ""
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
if path:  # only rebuild when a relevant file was touched (cheap no-op otherwise)
    rel = os.path.relpath(os.path.realpath(path), os.path.realpath(root))
    if not re.match(r"^(\.claude/(skills|library)/|scripts/tools/)", rel) or rel.endswith("INDEX.md"):
        sys.exit(0)
lib = os.path.join(root, ".claude", "library")

def purpose(rel):
    try:
        text = open(os.path.join(root, rel), encoding="utf8", errors="ignore").read(4000)
    except OSError:
        return ""
    m = re.search(r"^description:\s*(.+)$", text, re.M)
    if m:
        return m.group(1).strip()
    if rel.endswith(".md"):
        h = re.search(r"^#\s+(.+)$", text, re.M)
        if h:
            return h.group(1).strip()
    for line in text.splitlines()[1:12]:
        line = re.sub(r"^[\s#/*\"'-]+", "", line).strip()
        if len(line) > 25:
            return line
    return ""

def mtime(rel):
    return datetime.date.fromtimestamp(os.path.getmtime(os.path.join(root, rel))).isoformat()

rows = []
skills = os.path.join(root, ".claude", "skills")
for name in sorted(os.listdir(skills)) if os.path.isdir(skills) else []:
    rel = f".claude/skills/{name}/SKILL.md"
    if os.path.isfile(os.path.join(root, rel)):
        rows.append((name, "skill", rel))
for dirpath, dirs, files in os.walk(lib):
    dirs[:] = [d for d in dirs if not d.startswith((".", "__"))]
    for f in sorted(files):
        if f == "INDEX.md" or f.startswith(".") or f.endswith(".pyc"):
            continue
        rel = os.path.relpath(os.path.join(dirpath, f), root)
        parts = rel.split(os.sep)
        rows.append((f, parts[2] if len(parts) > 3 else "library", rel))
tools = os.path.join(root, "scripts", "tools")
for f in sorted(os.listdir(tools)) if os.path.isdir(tools) else []:
    if os.path.isfile(os.path.join(tools, f)) and not f.startswith("."):
        rows.append((f, "tool", f"scripts/tools/{f}"))

out = ["# Library index (rebuilt automatically by .claude/library/scripts/update_index.py)\n",
       "| Artifact | Category | Path | Purpose | Updated |", "|---|---|---|---|---|"]
for name, cat, rel in sorted(rows, key=lambda r: (r[1], r[2])):
    try:
        out.append(f"| {name} | {cat} | `{rel}` | {purpose(rel).replace('|', '/')[:160]} | {mtime(rel)} |")
    except OSError:
        continue  # deleted while the index was being built
try:
    os.makedirs(lib, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=lib, prefix=".index-", suffix=".md")
    with os.fdopen(fd, "w", encoding="utf8") as f:
        f.write("\n".join(out) + "\n")
    os.replace(tmp, os.path.join(lib, "INDEX.md"))
except OSError:
    pass
sys.exit(0)
