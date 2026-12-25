#!/usr/bin/env python3
"""Build an ATS-friendly CV (DOCX, plus PDF when LibreOffice exists) from a PRIVATE facts JSON.

  build_cv.py FACTS.json OUTDIR [--only NAME]   build every variant (or one)
  build_cv.py FACTS.json --check                truth and style check only
  build_cv.py --self-test

This repo is public: FACTS.json and OUTDIR must be outside it (the script refuses otherwise).
Facts: {"banned": [...], "sources": {"5,167": "where the number comes from"}, "open": [...], "variants": {"name": {"file","name","headline","contact",
"summary","sections":[{"title","items":[{"head","sub","text","bullets"}]}]}}}
"""
import json, re, shutil, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
CLICHES = ["results-driven", "passionate about", "proven track record", "dynamic professional", "spearheaded",
           "leveraged", "synergy", "adept at", "seasoned", "cutting-edge", "detail-oriented", "fast-paced",
           "innovative solutions", "delve", "seamless", "transformative", "honed"]
# Any percentage, or any number of 3+ digits that is not a year, must be listed in "sources".
NUMBER = re.compile(r"\d[\d.,]*\s?(?:%|percent\b)|(?<![\d.,])(?!(?:19|20)\d\d(?!\d|,\d))\d(?:[\d,]*\d){2,}")


def texts(v):
    if isinstance(v, str): yield v
    elif isinstance(v, dict):
        for x in v.values(): yield from texts(x)
    elif isinstance(v, list):
        for x in v: yield from texts(x)


def check(facts):
    """Return a list of problems. Empty list = safe to build."""
    bad = []
    for name, var in facts["variants"].items():
        body = "\n".join(texts(var))
        low = body.lower()
        for b in facts.get("banned", []):
            # digits need a boundary, so "15%" does not match "115%"
            if re.search(r"(?<!\w)(?<!\d[.,])" + re.escape(b.lower()) + r"(?!\w)", low): bad.append(f"{name}: banned claim '{b}'")
        for n in NUMBER.findall(body.replace(var.get("contact", ""), "")):
            if n not in facts.get("sources", {}): bad.append(f"{name}: number '{n}' has no entry in sources")
        for c in CLICHES:
            if re.search(r"\b" + re.escape(c) + r"\b", low): bad.append(f"{name}: cliche '{c}'")
        if re.search(r"\[(confirm|todo|tbc)|\bTODO\b|lorem", body, re.I): bad.append(f"{name}: placeholder left in text")
        if "\u2014" in body: bad.append(f"{name}: long dash")
        words = len(body.split())
        if words > 750: bad.append(f"{name}: {words} words, keep under 750")
    return bad


def docx(var, path):
    from docx import Document
    from docx.enum.text import WD_TAB_ALIGNMENT
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt, RGBColor
    d = Document()
    s = d.sections[0]
    s.page_width, s.page_height = Cm(21), Cm(29.7)
    s.left_margin = s.right_margin = Cm(2); s.top_margin = s.bottom_margin = Cm(1.3)
    st = d.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(10.5)
    st.paragraph_format.space_after = Pt(3); st.paragraph_format.line_spacing = 1.08
    ink = RGBColor(0x1F, 0x2A, 0x37)

    def para(text, size=None, bold=False, after=None, style=None):
        p = d.add_paragraph(style=style); r = p.add_run(text); r.bold = bold
        if size: r.font.size = Pt(size)
        if after is not None: p.paragraph_format.space_after = Pt(after)
        return p, r

    para(var["name"], 21, True, 0)[1].font.color.rgb = ink
    para(var["headline"], 12, False, 2)
    lines = var["contact"].split("\n")
    for i, line in enumerate(lines): para(line, 10, False, 6 if i == len(lines) - 1 else 0)
    para(var["summary"], after=4)
    for sec in var["sections"]:
        p = d.add_heading(sec["title"], level=1)
        p.paragraph_format.space_before = Pt(9); p.paragraph_format.space_after = Pt(4)
        for r in p.runs: r.font.name = "Calibri"; r.font.size = Pt(12); r.font.color.rgb = ink
        rf = p.runs[0]._element.get_or_add_rPr().get_or_add_rFonts()
        for a in list(rf.attrib):
            if "Theme" in a: del rf.attrib[a]
        b = OxmlElement("w:pBdr"); e = OxmlElement("w:bottom")
        for k, v in (("val", "single"), ("sz", "6"), ("space", "1"), ("color", "9AA5B1")): e.set(qn("w:" + k), v)
        b.append(e); p._p.get_or_add_pPr().append(b)
        for it in sec["items"]:
            if it.get("head"):
                p, _ = para(it["head"], bold=True, after=1)
                p.paragraph_format.keep_with_next = True
                if it.get("bullets") or it.get("text"): p.paragraph_format.space_before = Pt(3)
                if it.get("sub"):
                    p.paragraph_format.tab_stops.add_tab_stop(Cm(17), WD_TAB_ALIGNMENT.RIGHT)
                    p.add_run("\t" + it["sub"])
            if it.get("text"): para(it["text"], after=3)
            for x in it.get("bullets", []): para(x, after=1, style="List Bullet")
    d.core_properties.author = var["name"]; d.core_properties.title = f"{var['name']} CV"
    d.core_properties.comments = ""
    d.save(path)


def main(a):
    if "--self-test" in a:
        ok = {"banned": ["15%"], "sources": {"115%": "report"}, "variants": {"x": {"summary": "Reached 115% of plan"}}}
        ko = {"banned": ["15%"], "variants": {"x": {"summary": "Grew 15% in a year, results-driven"}}}
        assert check(ok) == [], check(ok)
        assert len(check(ko)) == 3, check(ko)
        t = lambda s, **k: check({**k, "variants": {"x": {"summary": s}}})
        assert t("Phoned clients from 2016 to 2020 in 14 languages") == []
        assert t("Cut costs by 57%") and t("Up 30 percent") and t("Reached 5,167 people")
        assert t("Reached 5,167 people", sources={"5,167": "insights"}) == []
        assert t("Canva,HubSpot", banned=["HubSpot"])
        print("self-test ok"); return 0
    if len(a) < 2: print(__doc__); return 2
    src = Path(a[0]).resolve()
    if src.is_relative_to(REPO): print("REFUSED: private facts must live outside this public repo"); return 1
    facts = json.loads(src.read_text(encoding="utf-8"))
    bad = check(facts)
    for b in bad: print("FAIL", b)
    for o in facts.get("open", []): print("OPEN (ask DIP):", o)
    if bad: return 1
    if "--check" in a: print("check ok"); return 0
    out = Path(a[1]).resolve()
    if out.is_relative_to(REPO): print("REFUSED: output must be outside this public repo"); return 1
    out.mkdir(parents=True, exist_ok=True)
    only = a[a.index("--only") + 1] if "--only" in a else None
    if only and only not in facts["variants"]: print("FAIL no variant named", only); return 1
    for name, var in facts["variants"].items():
        if only and name != only: continue
        if Path(var["file"]).name != var["file"]: print("REFUSED: file must be a plain name"); return 1
        f = out / (var["file"] + ".docx"); f.with_suffix(".pdf").unlink(missing_ok=True); docx(var, f); print("built", f)
        if shutil.which("soffice"):
            subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(out), str(f)],
                           check=True, capture_output=True, timeout=120)
            pdf = f.with_suffix(".pdf")
            if not pdf.exists(): print("FAIL no PDF made for", name); return 1
            print("built", pdf)
            if shutil.which("pdfinfo"):
                n = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout)[1])
                if n > var.get("max_pages", 1): print(f"FAIL {name}: {n} pages"); return 1
    return 0


if __name__ == "__main__": sys.exit(main(sys.argv[1:]))
