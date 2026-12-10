#!/usr/bin/env python3
"""Roll the SWBF3-PC folder back to a snapshot made by snapshot.py, then PROVE it with hashes.
- every top-level file in the snapshot is restored if missing or changed;
- top-level files that did not exist at snapshot time (injected dlls, proxies like version.dll / dinput8.dll,
  new ini files) are MOVED to qa_harness/quarantine/<time>/ (never deleted) so they can be studied;
- DATA/UPDATE are checked against the recorded hashes and any change is reported (never auto-edited).
usage:  python rollback_to_baseline.py [GAME_DIR] [--snapshot NAME] [--dry-run]
Exit code 0 = folder matches the snapshot; 1 = mismatch left (see report)."""
import argparse, datetime, hashlib, json, os, shutil, sys

def sha256(path, buf=1 << 20):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(buf):
            h.update(chunk)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("game_dir", nargs="?", default=".")
    ap.add_argument("--snapshot", help="folder name under qa_harness/backups (default: newest)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    root = os.path.abspath(a.game_dir)
    bdir = os.path.join(root, "qa_harness", "backups")
    snaps = sorted(d for d in os.listdir(bdir) if os.path.isfile(os.path.join(bdir, d, "manifest.json"))) if os.path.isdir(bdir) else []
    if not snaps:
        sys.exit("no snapshot found: run snapshot.py first")
    snap = a.snapshot or snaps[-1]
    sdir = os.path.join(bdir, snap)
    man = json.load(open(os.path.join(sdir, "manifest.json"), encoding="utf-8"))
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    qdir = os.path.join(root, "qa_harness", "quarantine", stamp)
    acts, bad = [], []
    top = {k: v for k, v in man["copied"].items() if "/" not in k}
    for name, meta in top.items():
        live = os.path.join(root, name)
        if not os.path.exists(live) or sha256(live) != meta["sha256"]:
            acts.append(f"restore {name}")
            if not a.dry_run:
                shutil.copy2(os.path.join(sdir, name), live)
    for entry in os.listdir(root):
        p = os.path.join(root, entry)
        if os.path.isfile(p) and entry not in top:
            acts.append(f"quarantine new file {entry}")
            if not a.dry_run:
                os.makedirs(qdir, exist_ok=True); shutil.move(p, os.path.join(qdir, entry))
    for rel, meta in man.get("recorded_only", {}).items():
        p = os.path.join(root, *rel.split("/"))
        if not os.path.exists(p): bad.append(f"MISSING {rel}")
        elif os.path.getsize(p) != meta["bytes"] or ("sha256" in meta and sha256(p) != meta["sha256"]): bad.append(f"CHANGED {rel} (restore it from your original copy)")
    if not a.dry_run:
        for name, meta in top.items():
            p = os.path.join(root, name)
            if not os.path.exists(p) or sha256(p) != meta["sha256"]: bad.append(f"STILL DIFFERENT {name}")
    print(f"rollback to {snap}{' (dry run)' if a.dry_run else ''}")
    for x in acts: print("  -", x)
    for x in bad: print("  !", x)
    print("OK: folder matches the snapshot" if not bad else f"{len(bad)} problem(s) left")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
