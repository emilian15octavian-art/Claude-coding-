#!/usr/bin/env python3
"""python3 test_form.py - invented data only."""
import io, sys, tempfile, unittest
from pathlib import Path
from PIL import Image
from pypdf import PdfReader
from reportlab.pdfgen import canvas
sys.path.insert(0, str(Path(__file__).parent))
import form, json


class T(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        c = canvas.Canvas(str(self.d / "b.pdf"))
        c.drawString(50, 780, "Form")
        c.acroForm.textfield(name="Nume", x=50, y=700, width=200, height=20)
        c.acroForm.textfield(name="Tel", x=50, y=650, width=200, height=20)
        c.acroForm.checkbox(name="Da", x=50, y=600, size=15)
        c.showPage(); c.save()
        (self.d / "p.json").write_text(json.dumps({"name": "ȘTEFAN ȚĂRAN"}))
        Image.new("RGBA", (40, 10), (0, 0, 90, 255)).save(self.d / "s.png")

    def run_fill(self, **s):
        form.fill(str(self.d / "b.pdf"), {"profile": str(self.d / "p.json"), **s}, str(self.d / "o.pdf"))
        return PdfReader(self.d / "o.pdf")

    def test_fill_tick_sign(self):
        r = self.run_fill(fields={"Nume": "{name}"}, ticks=[{"page": 1, "at": [50, 600]}],
                          signature={"page": 1, "box": [300, 100, 80, 20], "image": str(self.d / "s.png"), "approved": "test"})
        self.assertIn("ȘTEFAN ȚĂRAN", r.pages[0].extract_text())
        self.assertEqual(len(r.pages[0].images), 1)
        self.assertEqual([w[2] for w in form.widgets(r)], ["Tel"])

    def test_refusals(self):
        for s in ({"fields": {"Nope": "x"}}, {"fields": {"Nume": "{cnp}"}}, {"fields": {"Nume": "x " * 900}},
                  {"ticks": [{"page": 1, "at": [1, 1]}]},
                  {"signature": {"page": 1, "box": [0, 0, 9, 9], "image": str(self.d / "s.png")}}):
            with self.assertRaises(SystemExit):
                self.run_fill(**s)

    def test_never_writes_into_repo(self):
        with self.assertRaises(SystemExit):
            form.fill(str(self.d / "b.pdf"), {}, str(Path(__file__).parent / "o.pdf"))

    def test_cnp(self):
        base = "100010100001"
        good = [base + str(k) for k in range(10) if form.cnp_ok(base + str(k))]
        self.assertEqual(len(good), 1)
        self.assertFalse(form.cnp_ok("123"))


unittest.main()
