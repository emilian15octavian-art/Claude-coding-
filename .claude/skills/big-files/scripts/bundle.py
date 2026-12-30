# /// script
# requires-python = ">=3.11"
# dependencies = ["py7zr==1.1.4", "markitdown[docx,pdf,pptx,xlsx]==0.1.9", "duckdb==2.0.1"]
# ///
"""Look inside bundles, documents and big tables without unpacking or reading everything.

  bundle.py check A.zip                 every file intact? safe names? fingerprint
  bundle.py list A.zip [word]           what is inside, biggest first
  bundle.py compare OLD.zip NEW.zip     added / removed / changed
  bundle.py search A.zip "text"         lines that match, also inside inner zips
  bundle.py show A.zip path/in/zip      one file (Word, PDF, Excel, PowerPoint become text)
  bundle.py table DATA.csv "SELECT ..." ask a big CSV, JSON or Parquet file (table name: t)

A folder works everywhere an archive does. Nothing is ever written next to the archive.
"""
import argparse, hashlib, io, os, re, stat, sys, tarfile, tempfile, zipfile
from pathlib import Path

DOCS = {".docx", ".pdf", ".pptx", ".xlsx", ".epub"}
ARCHIVES = (".zip", ".tar", ".tgz", ".tar.gz", ".tar.xz", ".tar.bz2", ".7z")
MAX_INNER = 300 * 2**20        # an inner archive or document bigger than this is skipped, and said so
MAX_TOTAL = 20 * 2**30         # unpacked size that smells like a zip bomb


def md5(f):
    h = hashlib.md5()
    for b in iter(lambda: f.read(1 << 20), b""):
        h.update(b)
    return h.hexdigest()


class Bundle:
    """names -> size, plus open(name). Links and devices are never followed."""

    def __init__(self, src, label=""):
        self.sizes, self.odd, self.tmp = {}, [], None
        name = str(label or src).lower()
        if isinstance(src, (str, Path)) and Path(src).is_dir():
            root = Path(src)
            for d, _, fs in os.walk(root):
                for f in fs:
                    p = Path(d, f)
                    rel = p.relative_to(root).as_posix()
                    if p.is_symlink() or not p.is_file():
                        self.odd.append(rel)
                    else:
                        self.sizes[rel] = p.stat().st_size
            self.open = lambda n: open(root / n, "rb")
        elif zipfile.is_zipfile(src):
            z = zipfile.ZipFile(src)
            for i in z.infolist():
                if i.is_dir():
                    continue
                if i.flag_bits & 1:
                    self.odd.append(i.filename + " (password)")
                if stat.S_ISLNK(i.external_attr >> 16):
                    self.odd.append(i.filename + " (link)")
                if i.filename in self.sizes:
                    self.odd.append(i.filename + " (twice in the archive)")
                self.sizes[i.filename] = i.file_size
            self.open = z.open
        elif name.endswith(".7z"):
            import py7zr
            with py7zr.SevenZipFile(src) as z:
                if z.needs_password():
                    raise SystemExit("this 7z has a password")
                infos = [i for i in z.list() if not i.is_directory]
                if sum(i.uncompressed for i in infos) > 5 * 2**30:
                    raise SystemExit("this 7z opens to more than 5 GB; not opening it here")
                self.tmp = tempfile.TemporaryDirectory()
                z.extractall(self.tmp.name)      # py7zr refuses paths that leave the folder
            inner = Bundle(self.tmp.name)
            self.sizes, self.odd, self.open = inner.sizes, inner.odd, inner.open
        else:
            try:
                t = tarfile.open(src) if isinstance(src, (str, Path)) else tarfile.open(fileobj=src)
            except tarfile.TarError:
                raise SystemExit(f"{label or src}: not an archive I can open, or it is damaged")
            for m in t.getmembers():
                if m.isfile():
                    self.sizes[m.name] = m.size
                elif not m.isdir():
                    self.odd.append(m.name + " (link or device)")
            self.open = t.extractfile


def base(names):
    """A single top folder is only a wrapper: leave it out when comparing two bundles."""
    tops = {n.split("/")[0] for n in names}
    return next(iter(tops)) + "/" if len(tops) == 1 and all("/" in n for n in names) else ""


def name_problems(names):
    out, seen = [], {}
    for n in names:
        parts = n.replace("\\", "/").split("/")
        if n.startswith(("/", "\\")) or ".." in parts or re.match(r"^[A-Za-z]:", n):
            out.append(f"DANGER, leaves its folder: {n}")
        for p in parts:
            if re.search(r'[<>:"|?*\x00-\x1f]', p) or p != p.rstrip(" .") and p not in (".", ".."):
                out.append(f"Windows refuses this name: {n}")
            elif re.match(r"(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)", p):
                out.append(f"Windows refuses this name: {n}")
        if len(n) > 200:
            out.append(f"path of {len(n)} characters, too long for some Windows PCs: {n}")
        if seen.setdefault(n.lower(), n) != n:
            out.append(f"same name on Windows as another file: {n}")
    return out


def check(a):
    bad = 0
    if os.path.isfile(a.src):
        with open(a.src, "rb") as f:
            print(f"size {os.path.getsize(a.src):,}  md5 {md5(f)}")
    b = Bundle(a.src)
    total = sum(b.sizes.values())
    if total > MAX_TOTAL:
        sys.exit(f"STOP: opens to {total/2**30:.0f} GB, looks like a zip bomb")
    for n, s in b.sizes.items():
        try:
            with b.open(n) as f:
                got = sum(len(c) for c in iter(lambda: f.read(1 << 20), b""))
            ok = got == s
            why = f"{got} of {s} bytes"
        except Exception as e:
            ok, why = False, str(e)
        if not ok:
            bad += 1
            print(f"DAMAGED {n}: {why}")
    notes = name_problems(b.sizes) + [f"look at this one: {o}" for o in b.odd]
    print("\n".join(notes)) if notes else None
    danger = sum(n.startswith("DANGER") for n in notes)
    print(f"{len(b.sizes)} files, {total/2**20:.0f} MB opened, {bad} damaged, {len(notes)} notes")
    sys.exit(1 if bad or danger or not b.sizes else 0)


def listing(a):
    b = Bundle(a.src)
    rows = [(s, n) for n, s in b.sizes.items() if not a.word or a.word.lower() in n.lower()]
    for s, n in sorted(rows, reverse=True)[: a.max]:
        print(f"{s:>13,}  {n}")
    print(f"{len(rows)} of {len(b.sizes)} files" + (f", first {a.max} shown" if len(rows) > a.max else ""))


def compare(a):
    def prints(src):
        b = Bundle(src)
        cut = len(base(b.sizes))
        out = {}
        for n in b.sizes:
            with b.open(n) as f:
                out[n[cut:]] = md5(f)
        return out
    x, y = prints(a.src), prints(a.other)
    for label, names in (("only in the first", x.keys() - y.keys()), ("only in the second", y.keys() - x.keys()),
                         ("changed", {n for n in x.keys() & y.keys() if x[n] != y[n]})):
        print(f"{label}: {len(names)}")
        for n in sorted(names)[: a.max]:
            print("   ", n)
    print("the same:", sum(x[n] == y[n] for n in x.keys() & y.keys()))


def as_text(name, data):
    if Path(name).suffix.lower() in DOCS:
        from markitdown import MarkItDown
        return MarkItDown(enable_plugins=False).convert_stream(io.BytesIO(data), file_extension=Path(name).suffix.lower()).text_content
    if b"\0" in data[:4096] and data[:2] not in (b"\xff\xfe", b"\xfe\xff"):
        return None
    return data.decode("utf-16" if data[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8", "replace")


def search(a):
    rx, hits, skipped = re.compile(a.text if a.regex else re.escape(a.text), re.I), 0, []

    def walk(b, prefix, depth):
        nonlocal hits
        for n, s in b.sizes.items():
            low = n.lower()
            if s > MAX_INNER:
                skipped.append(prefix + n)
                continue
            try:
                with b.open(n) as f:
                    data = f.read()
                if low.endswith(ARCHIVES):
                    if depth < 3:
                        walk(Bundle(io.BytesIO(data), n), prefix + n + " > ", depth + 1)
                    else:
                        skipped.append(prefix + n)
                    continue
                text = as_text(n, data)
            except (Exception, SystemExit) as e:
                skipped.append(f"{prefix}{n} ({str(e)[:60]})")
                continue
            for k, line in enumerate((text or "").splitlines(), 1):
                m = rx.search(line)
                if m:
                    hits += 1
                    if hits <= a.max:
                        print(f"{prefix}{n}:{k}: {line[max(0, m.start()-80):m.end()+160].strip()}")

    walk(Bundle(a.src), "", 0)
    print(f"{hits} lines match" + (f", first {a.max} shown" if hits > a.max else ""))
    if skipped:
        print(f"NOT searched ({len(skipped)}):", "; ".join(skipped[:10]))


def show(a):
    b = Bundle(a.src)
    n = a.path if a.path in b.sizes else next((x for x in b.sizes if x.endswith("/" + a.path)), None)
    if not n:
        sys.exit("no such file inside")
    if b.sizes[n] > MAX_INNER:
        sys.exit("bigger than 300 MB, use search or table")
    with b.open(n) as f:
        text = as_text(n, f.read())
    if text is None:
        sys.exit(f"{n}: {b.sizes[n]:,} bytes, picture, sound or program, not text")
    print(text[: a.max * 100] + (f"\n... cut, {len(text):,} characters in all" if len(text) > a.max * 100 else ""))


def table(a):
    import duckdb
    db = duckdb.connect()
    db.execute("CREATE VIEW t AS SELECT * FROM '" + str(Path(a.src).resolve()).replace("'", "''") + "'")
    print(db.sql(a.sql or "SUMMARIZE t"))


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
s = p.add_subparsers(required=True)
for name, fn, extra in (("check", check, []), ("list", listing, ["word?"]), ("compare", compare, ["other"]),
                        ("search", search, ["text"]), ("show", show, ["path"]), ("table", table, ["sql?"])):
    q = s.add_parser(name)
    q.add_argument("src")
    for e in extra:
        q.add_argument(e.rstrip("?"), **({"nargs": "?"} if e.endswith("?") else {}))
    q.add_argument("--max", type=int, default=60)
    if name == "search":
        q.add_argument("--regex", action="store_true")
    q.set_defaults(fn=fn)
if __name__ == "__main__":
    a = p.parse_args()
    a.fn(a)
