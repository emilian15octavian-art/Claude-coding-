#!/usr/bin/env python3
"""setup_check.py: what is set up so far for the skill finder, without ever showing a key.

    python setup_check.py [--business FOLDER]           what is set, not set, done or skipped
    python setup_check.py keyfile --add GITHUB_TOKEN     make the key file, add an empty line, say how to open it
    python setup_check.py keyfile --add NAME --open      also open it in the computer's text editor
    python setup_check.py mark github done               remember progress: done or skipped
    python setup_check.py tier full                      remember the tier they chose: basic or full
    python setup_check.py deny-rule                      show the rule that keeps Claude out of the key file
    python setup_check.py deny-rule --add                add it to Claude Code's settings, only after a yes

Standard library only. It reads key names and whether each has a value. It never prints a value.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

PACK = "skill-finder"
# Each tool: a short name, what to call it, and the keys that mean it is set up. No keys means a click-only step.
TOOLS = [
    ("website", "Your website address (read first, so the search fits your business)", []),
    ("github", "A free GitHub token (a second library, and 5,000 lookups an hour)", ["GITHUB_TOKEN"]),
    ("node", "Node.js 22.20 or newer (optional: the official skills.sh installer)", []),
]
TIERS = ("basic", "full")
KEYS_FILE = Path.home() / ".config" / "claude-skills" / "keys.env"
DENY_RULES = [
    "Read(~/.config/claude-skills/keys.env)",
    "Edit(~/.config/claude-skills/keys.env)",
]


def say(msg: str) -> None:
    print(msg, flush=True)


def node_status() -> str:
    """Is Node.js 22.20 or newer here? Only the official skills.sh installer needs it; the finder installs without it."""
    exe = shutil.which("node")
    if not exe:
        return "not installed (optional)"
    try:
        out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=15).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return "installed, version unknown"
    m = re.match(r"v(\d+)\.(\d+)", out)
    if m and (int(m.group(1)), int(m.group(2))) >= (22, 20):
        return f"found ({out})"
    return f"too old ({out or 'unknown'}; 22.20 or newer is needed)"


def tighten_keys() -> None:
    """Only this account should read the key file. Windows has no such mode bits, and keeps a home folder private itself."""
    if os.name == "nt":
        return
    for path, mode in ((KEYS_FILE.parent, 0o700), (KEYS_FILE, 0o600)):
        try:
            path.chmod(mode)
        except OSError:
            pass


def settings_path() -> Path:
    folder = os.environ.get("CLAUDE_CONFIG_DIR")
    return (Path(folder) if folder else Path.home() / ".claude") / "settings.json"


def cmd_deny(a) -> int:
    path = settings_path()
    if not a.add:
        say(f"This would add these lines under permissions, deny, in {path}:")
        for rule in DENY_RULES:
            say(f"  {rule}")
        say("They stop Claude reading or editing your key file with its file tools and common shell commands. "
            "They do not stop every possible script, so this is a strong check, not a lock. Nothing was changed.")
        return 0
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig")) if path.exists() else {}
    except (OSError, ValueError):
        say(f"I could not read {path} as settings, so I left it alone. Add the lines by hand, or fix that file first.")
        return 1
    if not isinstance(data, dict):
        say(f"{path} is not the shape I expected, so I left it alone.")
        return 1
    perms = data.setdefault("permissions", {})
    deny = perms.setdefault("deny", [])
    new = [r for r in DENY_RULES if r not in deny]
    deny.extend(new)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.with_suffix(".json.before-deny-rule").write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    say(f"Added {len(new)} rules to {path}. Start a new session to be sure they are in force." if new else "Those rules are already there.")
    return 0


def names_with_values() -> set:
    """Only the names that have a real value. The values go no further than this function."""
    have = set()
    try:
        lines = KEYS_FILE.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return have
    for line in lines:
        line = line.strip()
        if line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        if value and not value.lower().startswith("your"):
            have.add(name.replace("export ", "").strip())
    return have


def state_path() -> Path:
    return KEYS_FILE.parent / f"setup-{PACK}.json"


def read_state() -> dict:
    try:
        data = json.loads(state_path().read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def write_state(state: dict) -> None:
    path = state_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, indent=1), encoding="utf-8")


def cmd_status(a) -> int:
    tighten_keys()
    have = names_with_values()
    state = read_state()
    say(f"Python {platform.python_version()}. Running from: {Path.cwd()}")
    say(f"Key file: {KEYS_FILE}" if KEYS_FILE.is_file() else f"Key file: none yet. It will go at {KEYS_FILE}")
    chosen = state.get("tier")
    say(f"Tier: {chosen}" if chosen in TIERS else "Tier: not chosen yet (basic or full)")
    brain = Path(a.business) / "brain" if a.business else None
    for key, label, names in TOOLS:
        mark = state.get(key)
        if names:
            status = "set" if all(n in have for n in names) else "not set"
        elif key == "node":
            status = node_status()
        elif key == "website" and state.get("website_url"):
            status = f"saved ({state['website_url']})"
        else:
            status = "not set up"
        if mark == "skipped" and status != "set" and not status.startswith(("found", "saved")):
            status = "skipped"
        elif mark == "done" and status in ("not set up",):
            status = "done"
        say(f"{label}: {status}")
    return 0


def cmd_keyfile(a) -> int:
    target = KEYS_FILE
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        text = target.read_text(encoding="utf-8-sig") if target.exists() else ""
    except OSError as exc:
        say(f"I could not open {target}: {exc}")
        return 1
    present = {ln.split("=", 1)[0].replace("export ", "").strip() for ln in text.splitlines() if "=" in ln and not ln.lstrip().startswith("#")}
    new = [n for n in (a.add or []) if n not in present]
    header = "# Put each value right after the equals sign, then save. Do not share this file or paste it into a chat.\n"
    if not text:
        text = header
    if new:
        text = text.rstrip("\n") + "\n" + "".join(f"{n}=\n" for n in new)
    target.write_text(text, encoding="utf-8", newline="\n")
    tighten_keys()
    say(f"Key file: {target}")
    say(f"Added empty lines for: {', '.join(new)}" if new else "The lines it needs are already there.")
    if os.name == "nt":
        say(f"To open it yourself: press the Windows key, type Notepad, press Enter, then File, Open, and paste this path: {target}")
    elif sys.platform == "darwin":
        say(f"To open it yourself: open Terminal and run: open -e \"{target}\"")
    else:
        say(f"To open it, use any text editor. The path is: {target}")
    if a.open:
        try:
            if os.name == "nt":
                subprocess.Popen(["notepad", str(target)])
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-e", str(target)])
            else:
                say("I cannot open a window from here, so open it yourself.")
        except OSError:
            say("I could not open it from here, so open it yourself.")
    return 0


def cmd_mark(a) -> int:
    known = [t[0] for t in TOOLS]
    if a.tool not in known:
        say(f"I only track: {', '.join(known)}.")
        return 2
    state = read_state()
    state[a.tool] = a.state
    write_state(state)
    say(f"Saved: {a.tool} is {a.state}.")
    return 0


def cmd_tier(a) -> int:
    state = read_state()
    state["tier"] = a.tier
    write_state(state)
    if a.tier == "full":
        say("Saved: full. With your free GitHub token, searches also look inside every public SKILL.md file on GitHub, "
            "and GitHub allows 5,000 lookups an hour, so I can read every file of more skills per search. You can switch back with: tier basic")
    else:
        say("Saved: basic. Searches cover the whole skills.sh library, and GitHub allows 60 lookups an hour, "
            "enough to read every file of the top few skills for a handful of jobs. You can switch with: tier full")
    return 0


def cmd_website(a) -> int:
    url = a.url.strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    state = read_state()
    state["website_url"] = url
    write_state(state)
    say(f"Saved your website: {url}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="What is set up so far. Never shows a key.")
    ap.add_argument("--business", help="the business folder")
    sub = ap.add_subparsers(dest="cmd")
    p = sub.add_parser("website")
    p.add_argument("url")
    p = sub.add_parser("tier")
    p.add_argument("tier", choices=TIERS)
    p = sub.add_parser("keyfile")
    p.add_argument("--add", action="append")
    p.add_argument("--open", action="store_true")
    p = sub.add_parser("deny-rule")
    p.add_argument("--add", action="store_true", help="the person said yes after seeing the rule")
    p = sub.add_parser("mark")
    p.add_argument("tool")
    p.add_argument("state", choices=["done", "skipped"])
    a = ap.parse_args()
    try:
        if a.cmd == "keyfile":
            return cmd_keyfile(a)
        if a.cmd == "mark":
            return cmd_mark(a)
        if a.cmd == "tier":
            return cmd_tier(a)
        if a.cmd == "deny-rule":
            return cmd_deny(a)
        if a.cmd == "website":
            return cmd_website(a)
        return cmd_status(a)
    except Exception as exc:  # a stranger should never see a stack trace
        say(f"Something went wrong: {type(exc).__name__}. Tell me what you were doing and I will look.")
        return 1


if __name__ == "__main__":
    sys.exit(main())
