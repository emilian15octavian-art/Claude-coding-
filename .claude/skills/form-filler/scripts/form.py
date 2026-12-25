#!/usr/bin/env python3
"""List, fill and sign PDF forms. Needs pypdf, reportlab, Pillow.

  form.py fields blank.pdf                      list every field, page and position
  form.py fill blank.pdf spec.json out.pdf      fill; refuses if a spec field does not exist

spec.json (keep it OUTSIDE the repo, it holds private data):
{"profile": "/private/profile.json",
 "fields": {"CNP[0]": "{cnp}", "Reason": "free text, wraps and shrinks to fit"},
 "ticks":  [{"page": 1, "at": [87, 427]}],                    lower-left corner from `fields`
 "text":   [{"page": 5, "at": [72, 628], "value": "25.12.2026"}],
 "signature": {"page": 5, "box": [428, 612, 104, 28], "image": "/private/sig.png", "approved": "DIP, date, which form"}}
"""
import io, json, re, sys
from pathlib import Path

FONTS = ["/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
MIN_SIZE = 6.0


def widgets(reader):
    for no, page in enumerate(reader.pages, 1):
        for ref in page.get("/Annots") or []:
            o = ref.get_object()
            if o.get("/Subtype") != "/Widget":
                continue
            parent = o["/Parent"].get_object() if o.get("/Parent") else {}
            yield (no, ref, str(o.get("/T") or parent.get("/T") or ""),
                   str(o.get("/FT") or parent.get("/FT") or ""), [float(v) for v in o["/Rect"]])


def cnp_ok(s):
    """Romanian personal number: 13 digits with a check digit."""
    if not re.fullmatch(r"\d{13}", s):
        return False
    r = sum(int(a) * int(b) for a, b in zip(s, "279146358279")) % 11
    return int(s[12]) == (1 if r == 10 else r)


def resolve(value, profile):
    def sub(m):
        if not profile.get(m[1]):
            raise SystemExit(f"Missing in profile: {m[1]}")
        return str(profile[m[1]])
    return re.sub(r"\{(\w+)\}", sub, value)


def fill(blank, spec, out):
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import ArrayObject, NameObject
    from reportlab.lib.utils import ImageReader, simpleSplit
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.pdfgen import canvas

    if any((d / ".git").exists() for d in Path(out).resolve().parents):
        raise SystemExit("Refusing: the output is inside a git repository. Write it to a private folder.")
    font = next((f for f in FONTS if Path(f).exists()), None)
    if not font:
        raise SystemExit("No font with Romanian letters found")
    pdfmetrics.registerFont(TTFont("F", font))
    profile = json.loads(Path(spec["profile"]).read_text()) if spec.get("profile") else {}
    if profile.get("cnp") and not cnp_ok(profile["cnp"]):
        raise SystemExit("The CNP in the profile fails its check digit")
    sig = spec.get("signature")
    if sig and not sig.get("approved"):
        raise SystemExit("Signature needs 'approved': who approved it, when, for which form")

    writer = PdfWriter(clone_from=PdfReader(blank))
    found = list(widgets(writer))
    values = {k: resolve(v, profile) for k, v in spec.get("fields", {}).items()}
    ticks = {(t["page"], *map(round, t["at"])) for t in spec.get("ticks", [])}
    corners = {(p, round(r[0]), round(r[1])) for p, _, _, _, r in found}
    bad = (values.keys() - {n for _, _, n, _, _ in found}) | (ticks - corners)
    if bad:
        raise SystemExit(f"Not on this form: {sorted(map(str, bad))}")

    done = {}
    for no, page in enumerate(writer.pages, 1):
        box, buf = page.mediabox, io.BytesIO()
        c = canvas.Canvas(buf, pagesize=(float(box.right), float(box.top)))
        c.setFont("F", 10)
        for p, ref, name, _, (x0, y0, x1, y1) in found:
            if p != no:
                continue
            if name in values:
                size = min(9.0, max(MIN_SIZE, y1 - y0 - 3))
                while True:
                    lines = simpleSplit(values[name], "F", size, x1 - x0 - 6)
                    if len(lines) * size * 1.2 <= max(y1 - y0 - 2, size * 1.2):
                        break
                    size -= 0.1
                    if size < MIN_SIZE:
                        raise SystemExit(f"Text too long for {name}: shorten it or move it to an annex")
                y = y1 - size - 1
                for line in lines:
                    c.setFont("F", size); c.drawString(x0 + 3, y, line); y -= size * 1.2
            elif (no, round(x0), round(y0)) in ticks:
                c.setLineWidth(1.4)
                c.line(x0 + 3, y0 + 3, x1 - 3, y1 - 3); c.line(x0 + 3, y1 - 3, x1 - 3, y0 + 3)
                c.setLineWidth(0.6); c.rect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2)
            else:
                continue
            done.setdefault(no, []).append(ref)
        for t in spec.get("text", []):
            if t["page"] == no:
                c.setFont("F", t.get("size", 10)); c.drawString(*t["at"], resolve(t["value"], profile))
        if sig and sig["page"] == no:
            x, y, w, h = sig["box"]
            c.drawImage(ImageReader(sig["image"]), x, y, w, h, mask="auto", preserveAspectRatio=True)
        c.showPage(); c.save()
        page.merge_page(PdfReader(io.BytesIO(buf.getvalue())).pages[0])
        # Filled fields become plain page text, so every viewer and printer shows them.
        if no in done:
            page[NameObject("/Annots")] = ArrayObject([a for a in page["/Annots"] if a not in done[no]])
    writer.write(out)
    empty = [f"p{p} {n}" for p, r, n, ft, _ in found if ft == "/Tx" and r not in done.get(p, [])]
    print(f"Wrote {out}")
    print("Left empty, check each one:", ", ".join(empty) or "none")


def main(a):
    if len(a) == 2 and a[0] == "fields":
        from pypdf import PdfReader
        n = 0
        for p, _, name, ft, r in widgets(PdfReader(a[1])):
            n += 1; print(f"p{p}\t{ft}\t{name}\t{[round(v) for v in r]}")
        if not n:
            print("No fillable fields: place everything with 'text' and 'signature' positions")
    elif len(a) == 4 and a[0] == "fill":
        fill(a[1], json.loads(Path(a[2]).read_text()), a[3])
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
