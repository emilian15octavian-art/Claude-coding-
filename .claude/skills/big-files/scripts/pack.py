#!/usr/bin/env python3
"""Make files small enough to send, and prove they arrive whole. Never changes or deletes the original.

  pack.py zip OUT.zip FILE_OR_FOLDER... [--max-mb N]   pack, check, split when over N MB
  pack.py 7z  OUT.7z  FILE_OR_FOLDER... [--max-mb N]   smaller than zip (needs 7-Zip)
  pack.py song MASTER OUT.mp3 --max-mb N [--min-kbps 192]   best MP3 that fits the limit
  pack.py join FIRST_PART OUT                          put parts back together and check
  pack.py --self-test
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

MB = 1_000_000
RATES = (320, 256, 224, 192, 160, 128)
PRIVATE = re.compile(r"(^\.env)|(\.(pem|key|p12|pfx|kdbx)$)|(^id_(rsa|ed25519|ecdsa))|(credentials|token|secret).*\.json$", re.I)
SKIP = {".git", "node_modules", "__pycache__", ".DS_Store", "Thumbs.db"}


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def collect(sources):
    out, names = [], set()
    for s in map(Path, sources):
        if not s.exists():
            sys.exit(f"❌ not found: {s}")
        for f in [s] if s.is_file() else sorted(s.rglob("*")):
            rel = Path(s.name) if s.is_file() else Path(s.resolve().name) / f.relative_to(s)
            if set(rel.parts) & SKIP or f.is_dir():
                continue
            if f.is_symlink():
                print(f"⚠️ left out, a link and not a file: {rel}")
                continue
            if PRIVATE.search(f.name):
                sys.exit(f"❌ stopped: {rel} looks like a password or key file. Take it out first.")
            if str(rel).lower() in names:
                sys.exit(f"❌ stopped: two files would be called {rel}")
            names.add(str(rel).lower())
            out.append((f, rel))
    return out or sys.exit("❌ nothing to pack")


def new(p):
    p = Path(p)
    return sys.exit(f"❌ {p} already exists, choose another name") if p.exists() else p


def split(p, limit):
    """Cut into numbered parts; the list of fingerprints goes next to them."""
    if not limit or p.stat().st_size <= limit:
        return [p]
    parts = []
    with open(p, "rb") as f:
        while chunk := f.read(limit):
            q = new(f"{p}.{len(parts) + 1:03d}")
            q.write_bytes(chunk)
            parts.append(q)
    note = new(f"{p}.parts.json")
    note.write_text(json.dumps({"name": p.name, "sha256": sha(p), "parts": {q.name: sha(q) for q in parts}}, indent=1))
    p.unlink()  # our own fresh archive, now in parts
    return parts + [note]


def report(files):
    for f in files:
        print(f"✅ {f}  {f.stat().st_size / MB:.2f} MB  sha256 {sha(f)[:16]}")
    return files


def pack(kind, out, sources, limit):
    out, items = new(out), collect(sources)
    if kind == "zip":
        with zipfile.ZipFile(out, "x", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for f, rel in items:
                z.write(f, rel.as_posix())
        with zipfile.ZipFile(out) as z:
            for f, rel in items:
                if hashlib.sha256(z.read(rel.as_posix())).hexdigest() != sha(f):
                    sys.exit(f"❌ {rel} is damaged inside the zip")
    else:
        exe = shutil.which("7zz") or shutil.which("7z") or sys.exit("❌ 7-Zip is missing: apt-get install -y 7zip")
        with tempfile.TemporaryDirectory(dir=out.resolve().parent) as t:
            for f, rel in items:
                (Path(t) / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, Path(t) / rel)
            subprocess.run([exe, "a", "-mx=9", "-bso0", "-bsp0", str(out.resolve()), "."], cwd=t, check=True)
        subprocess.run([exe, "t", "-bso0", "-bsp0", str(out)], check=True)
    before = sum(f.stat().st_size for f, _ in items)
    print(f"{len(items)} files, {before / MB:.2f} MB before, {out.stat().st_size / MB:.2f} MB after")
    return report(split(out, limit))


def seconds(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout)


def song(master, out, limit, low):
    out, dur = new(out), seconds(master)
    for k in [r for r in RATES if r >= low]:
        if dur * k * 125 + 60_000 > limit:
            continue
        subprocess.run(["ffmpeg", "-v", "error", "-n", "-i", str(master), "-map", "0:a:0", "-map_metadata", "0",
                        "-ar", "44100", "-c:a", "libmp3lame", "-b:a", f"{k}k", "-id3v2_version", "3", str(out)], check=True)
        if out.stat().st_size > limit:
            out.unlink()
            continue
        if abs(seconds(out) - dur) > 0.2:
            sys.exit("❌ the MP3 is not as long as the master")
        print(f"{k} kbps, {dur:.0f} s")
        return report([out])
    sys.exit(f"❌ does not fit in {limit / MB:.1f} MB at {low} kbps or better")


def join(first, out):
    first, out = Path(first), new(out)
    note = json.loads(Path(re.sub(r"\.\d{3}$", "", str(first)) + ".parts.json").read_text())
    with open(out, "xb") as f:
        for name, h in note["parts"].items():
            q = first.parent / Path(name).name
            if not q.exists() or sha(q) != h:
                f.close(); out.unlink()
                sys.exit(f"❌ part missing or damaged: {name}")
            f.write(q.read_bytes())
    if sha(out) != note["sha256"]:
        out.unlink()
        sys.exit("❌ the joined file is not the original")
    return report([out])


def fails(fn, *a):
    try:
        fn(*a)
    except SystemExit:
        return True
    return False


def self_test():
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); d = t / "Bleeding Debts"; (d / "sub").mkdir(parents=True)
        (d / "ăîș text.txt").write_text("scar " * 5000); (d / "sub/raw.bin").write_bytes(os.urandom(900_000))
        ok = {}
        ok["zip packs and checks"] = len(pack("zip", t / "a.zip", [d], None)) == 1
        ok["never overwrites"] = fails(pack, "zip", t / "a.zip", [d], None)
        parts = pack("zip", t / "b.zip", [d], 400_000)
        ok["splits under the limit"] = len(parts) == 4 and all(p.stat().st_size <= 400_000 for p in parts)
        ok["joins to a good zip"] = bool(join(parts[0], t / "c.zip")) and zipfile.ZipFile(t / "c.zip").testzip() is None
        parts[1].write_bytes(b"x" + parts[1].read_bytes()[1:])
        ok["damaged part is refused"] = fails(join, parts[0], t / "d.zip") and not (t / "d.zip").exists()
        ok["7z packs and checks"] = len(pack("7z", t / "a.7z", [d], None)) == 1
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=d=20", "-ac", "2", str(t / "m.flac")], check=True)
        r = song(t / "m.flac", t / "s.mp3", 700_000, 192)
        ok["song fits the limit"] = r[0].stat().st_size <= 700_000
        ok["song below the floor is refused"] = fails(song, t / "m.flac", t / "s2.mp3", 100_000, 192)
        (d / "server.key").write_text("x")
        ok["key files are refused"] = fails(pack, "zip", t / "k.zip", [d], None) and not (t / "k.zip").exists()
    for k, v in ok.items():
        print("✅" if v else "❌", k)
    print(f"{sum(ok.values())}/{len(ok)}")
    return 0 if all(ok.values()) else 1


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        sys.exit(self_test())
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = a.add_subparsers(dest="c", required=True)
    for k in ("zip", "7z"):
        p = s.add_parser(k); p.add_argument("out"); p.add_argument("src", nargs="+"); p.add_argument("--max-mb", type=float)
    p = s.add_parser("song"); p.add_argument("master"); p.add_argument("out")
    p.add_argument("--max-mb", type=float, required=True); p.add_argument("--min-kbps", type=int, default=192)
    p = s.add_parser("join"); p.add_argument("first"); p.add_argument("out")
    o = a.parse_args()
    if o.c == "song":
        song(o.master, o.out, int(o.max_mb * MB), o.min_kbps)
    elif o.c == "join":
        join(o.first, o.out)
    else:
        pack(o.c, o.out, o.src, int(o.max_mb * MB) if o.max_mb else None)
