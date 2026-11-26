#!/usr/bin/env python3
"""Zero-token bookkeeping (PostToolUse on Write|Edit): keeps .claude/library/INDEX.md listing every skill, library
file and media/ingest tool with its purpose, without spending model tokens. Reads the hook JSON on stdin; only acts
when the edited file is a skill, a library file or a scripts/tools script. Never fails the tool call (always exit 0)."""
import json, os, re, sys, datetime

try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
path = (data.get("tool_input") or {}).get("file_path") or ""
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
lib = os.path.join(root, ".claude", "library")
rel = os.path.relpath(os.path.realpath(path), os.path.realpath(root)) if path else ""
if not re.match(r"^(\.claude/(skills|library)/|scripts/tools/)", rel) or rel.endswith("INDEX.md"):
    sys.exit(0)

def purpose(file):
    try:
        text = open(os.path.join(root, file), encoding="utf8", errors="ignore").read(4000)
    except OSError:
        return ""
    m = re.search(r"^description:\s*(.+)$", text, re.M)
    if m:
        return m.group(1).strip()
    if file.endswith(".md"):
        h = re.search(r"^#\s+(.+)$", text, re.M)
        if h:
            return h.group(1).strip()
    for line in text.splitlines()[1:12]:
        line = re.sub(r"^[\s#/*\"'-]+", "", line).strip()
        if len(line) > 25:
            return line
    return ""

def category(file):
    if file.startswith(".claude/skills/"):
        return "skill"
    if file.startswith("scripts/tools/"):
        return "tool"
    return file.split("/")[2] if file.count("/") > 2 else "library"

rows = {}
idx = os.path.join(lib, "INDEX.md")
if os.path.exists(idx):
    for line in open(idx, encoding="utf8"):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 5 and cells[2].startswith(("`.claude", "`scripts")):
            rows[cells[2].strip("`")] = cells
key = rel if not rel.startswith(".claude/skills/") else "/".join(rel.split("/")[:3]) + "/SKILL.md"
if os.path.exists(os.path.join(root, key)):
    name = key.split("/")[2] if key.startswith(".claude/skills/") else os.path.basename(key)
    rows[key] = [name, category(key), f"`{key}`", purpose(key).replace("|", "/")[:160], datetime.date.today().isoformat()]
else:
    rows.pop(key, None)
os.makedirs(lib, exist_ok=True)
with open(idx, "w", encoding="utf8") as f:
    f.write("# Library index (auto-updated by .claude/library/scripts/update_index.py)\n\n")
    f.write("| Artifact | Category | Path | Purpose | Updated |\n|---|---|---|---|---|\n")
    for k in sorted(rows, key=lambda k: (rows[k][1], k)):
        f.write("| " + " | ".join(rows[k]) + " |\n")
sys.exit(0)
