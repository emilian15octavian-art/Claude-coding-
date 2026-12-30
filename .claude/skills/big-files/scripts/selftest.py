# /// script
# requires-python = ">=3.11"
# dependencies = ["py7zr==1.1.4", "python-docx==1.2.0"]
# ///
"""Builds small good and bad bundles, then checks bundle.py says the right thing about each."""
import io, json, subprocess, sys, tempfile, zipfile
from pathlib import Path
import py7zr
from docx import Document

TOOL = Path(__file__).with_name("bundle.py")
d = Path(tempfile.mkdtemp())
def run(*a):
    r = subprocess.run(["uv", "run", "-q", str(TOOL), *map(str, a)], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr
def mk(name, files):
    with zipfile.ZipFile(d / name, "w") as z:
        for n, c in files.items():
            z.writestr(n, c)
    return d / name
fails = []
def want(label, ok, out=""):
    print("ok  " if ok else "FAIL", label)
    if not ok: fails.append(label); print(out[-600:])

doc = io.BytesIO(); w = Document(); w.add_paragraph("the maze remembers"); w.save(doc)
inner = io.BytesIO()
with zipfile.ZipFile(inner, "w") as z: z.writestr("deep.txt", "hidden needle here")
good = mk("good.zip", {"top/a.txt": "one\nneedle two", "top/doc.docx": doc.getvalue(), "top/in.zip": inner.getvalue()})
c, o = run("check", good); want("good bundle passes", c == 0 and "3 files" in o and "0 damaged" in o, o)
raw = bytearray(good.read_bytes()); i = raw.find(b"needle two"); raw[i] ^= 1; (d / "bad.zip").write_bytes(raw)
c, o = run("check", d / "bad.zip"); want("one flipped byte is found", c == 1 and "DAMAGED top/a.txt" in o, o)
(d / "cut.zip").write_bytes(good.read_bytes()[:-200])
c, o = run("check", d / "cut.zip"); want("half upload is refused", c != 0, o)
c, o = run("check", mk("evil.zip", {"../../x.sh": "x"})); want("escaping path is flagged", c == 1 and "DANGER" in o, o)
c, o = run("check", mk("win.zip", {"a/what?.txt": "x", "a/B.txt": "1", "a/b.txt": "2"})); want("Windows name trouble is noted", o.count("Windows") == 2, o)
c, o = run("search", good, "needle"); want("search reaches the inner zip", "in.zip > deep.txt" in o and "2 lines match" in o, o)
c, o = run("search", good, "maze remembers"); want("search reads Word files", "doc.docx" in o and "1 lines match" in o, o)
new = mk("new.zip", {"other/a.txt": "one\nneedle 2", "other/doc.docx": doc.getvalue(), "other/n.txt": "n"})
c, o = run("compare", good, new); want("compare finds added, removed, changed", all(x in o for x in ("only in the first: 1", "only in the second: 1", "changed: 1", "the same: 1")), o)
with py7zr.SevenZipFile(d / "s.7z", "w") as z: z.writestr("seven needle", "x/s.txt")
c, o = run("search", d / "s.7z", "needle"); want("7z works", "s.txt:1" in o, o)
(d / "t.csv").write_text("song,plays\n" + "".join(f"Killer Maze,{i}\n" for i in range(200000)))
c, o = run("table", d / "t.csv", "SELECT count(*) c, sum(plays) s FROM t"); want("200,000 rows added up", "200000" in o and "19999900000" in o, o)
sys.exit(bool(fails))
