#!/usr/bin/env python3
"""Build cases/<id>/bundle/: numbered exhibits (images shrunk under --max-mb), timeline, manifest with SHA-256.

Usage: .venv/bin/python tools/bundle.py CASE_ID [--max-mb 1.75]
Takes every file logged in the ledger for the case. The originals are never changed; the bundle holds copies.
"""
import argparse, hashlib, io, json, os, shutil, sqlite3, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def shrink(src: Path, dst: Path, limit: int):
    try:
        from PIL import Image
    except ImportError:
        shutil.copy2(src, dst); return dst
    img = Image.open(src).convert("RGB")
    dst = dst.with_suffix(".jpg")
    q, scale = 90, 1.0
    while True:
        buf = io.BytesIO()
        im = img if scale == 1.0 else img.resize((int(img.width * scale), int(img.height * scale)))
        im.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() <= limit or (q <= 40 and scale <= 0.3):
            dst.write_bytes(buf.getvalue()); return dst
        if q > 50: q -= 10
        else: scale *= 0.8

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("case_id"); ap.add_argument("--max-mb", type=float, default=1.75)
    a = ap.parse_args()
    limit = int(a.max_mb * 1024 * 1024)
    case = ROOT / "cases" / a.case_id
    d = json.loads((case / "case_dossier.json").read_text())
    out = case / "bundle"; out.mkdir(exist_ok=True)
    con = sqlite3.connect(os.environ.get("LEGAL_SWARM_DB", ROOT / "evidence.db")); con.row_factory = sqlite3.Row
    rows = con.execute("SELECT * FROM evidence WHERE case_id=? ORDER BY id", (a.case_id,)).fetchall()
    manifest = []
    for n, r in enumerate(rows, 1):
        src = Path(r["path"])
        if sha(src) != r["sha256"]:
            sys.exit(f"evidence #{r['id']} no longer matches its hash; stop and investigate")
        dst = out / f"{n:02d}_{r['kind']}_{src.name}"
        if src.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and src.stat().st_size > limit:
            dst = shrink(src, dst, limit)
        else:
            shutil.copy2(src, dst)
        manifest.append({"exhibit": n, "file": dst.name, "evidence_id": r["id"], "original_sha256": r["sha256"],
                         "exhibit_sha256": sha(dst), "captured_utc": r["captured_utc"], "source": r["source"],
                         "over_limit": dst.stat().st_size > limit})
    tl = ["# Timeline: " + a.case_id, "", "| Date (UTC) | Amount | Descriptor | Method |", "|---|---|---|---|"]
    tl += [f"| {t.get('date_utc')} | {t.get('amount')} {t.get('currency')} | {t.get('descriptor_on_statement')} | {t.get('payment_method')} |"
           for t in d.get("transactions", [])]
    tl += ["", "## Events"] + [f"- {e}" for e in d.get("timeline", [])]
    tl += ["", "## Exhibits"] + [f"- {m['exhibit']:02d} {m['file']}  sha256 {m['original_sha256']}" for m in manifest]
    (out / "00_timeline.md").write_text("\n".join(tl) + "\n")
    (out / "bundle_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(manifest)} exhibits -> {out}" + ("  (some still over limit!)" if any(m["over_limit"] for m in manifest) else ""))

if __name__ == "__main__":
    main()
