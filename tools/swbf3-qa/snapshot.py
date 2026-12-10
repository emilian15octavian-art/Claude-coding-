#!/usr/bin/env python3
"""Backup snapshot + SHA-256 manifest of the SWBF3-PC game folder, BEFORE any change.
Copies every top-level file (exe, dlls, ini, cfg …) and the qa_harness reports into
qa_harness/backups/<UTC time>[-label]/ and writes manifest.json with each file's SHA-256 and size.
DATA\\ and UPDATE\\ are NOT copied (too big, never edited in place); their file list + hashes are
recorded so a later run can prove they were not touched.
usage:  python snapshot.py [GAME_DIR] [--label before-xinput-test] [--no-hash-data]
stdlib only, Windows/Linux/macOS."""
import argparse, datetime, hashlib, json, os, shutil, sys

BIG_DIRS = {"data", "update"}

def sha256(path, buf=1 << 20):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(buf):
            h.update(chunk)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("game_dir", nargs="?", default=".")
    ap.add_argument("--label", default="")
    ap.add_argument("--no-hash-data", action="store_true", help="skip hashing DATA/UPDATE (faster)")
    a = ap.parse_args()
    root = os.path.abspath(a.game_dir)
    if not os.path.isfile(os.path.join(root, "BattlefrontIII.exe")):
        sys.exit(f"BattlefrontIII.exe not found in {root}: run from the game folder or pass it.")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    name = f"{stamp}-{a.label}" if a.label else stamp
    dest = os.path.join(root, "qa_harness", "backups", name)
    os.makedirs(dest)
    manifest = {"created": stamp, "label": a.label, "game_dir": root, "copied": {}, "recorded_only": {}}
    for entry in sorted(os.listdir(root)):
        p = os.path.join(root, entry)
        if os.path.isfile(p):
            shutil.copy2(p, os.path.join(dest, entry))
            manifest["copied"][entry] = {"sha256": sha256(p), "bytes": os.path.getsize(p)}
    qa = os.path.join(root, "qa_harness")
    if os.path.isdir(qa):
        for dp, dn, fn in os.walk(qa):
            dn[:] = [d for d in dn if d not in ("backups", "quarantine")]
            for f in fn:
                src = os.path.join(dp, f); rel = os.path.relpath(src, root)
                if os.path.getsize(src) > 50 << 20:
                    continue
                os.makedirs(os.path.dirname(os.path.join(dest, rel)), exist_ok=True)
                shutil.copy2(src, os.path.join(dest, rel))
                manifest["copied"][rel.replace(os.sep, "/")] = {"sha256": sha256(src), "bytes": os.path.getsize(src)}
    for entry in os.listdir(root):
        if entry.lower() in BIG_DIRS and os.path.isdir(os.path.join(root, entry)):
            for dp, _, fn in os.walk(os.path.join(root, entry)):
                for f in fn:
                    src = os.path.join(dp, f); rel = os.path.relpath(src, root).replace(os.sep, "/")
                    manifest["recorded_only"][rel] = {"bytes": os.path.getsize(src), **({} if a.no_hash_data else {"sha256": sha256(src)})}
    with open(os.path.join(dest, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=1)
    print(f"snapshot {dest}: {len(manifest['copied'])} files copied, {len(manifest['recorded_only'])} DATA/UPDATE files recorded")

if __name__ == "__main__":
    main()
