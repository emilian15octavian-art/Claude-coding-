#!/usr/bin/env python3
"""Create cases/<CASE_ID>/ with a case_dossier.json from the template.

Usage: new_case.py CASE_ID [--from-json facts.json]
facts.json is merged shallowly on top of the template (top-level keys and one level down).
Also fills the statutory deadline estimates from the first transaction date.
"""
import argparse, copy, datetime as dt, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def merge(base, extra):
    for k, v in extra.items():
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            base[k].update(v)
        else:
            base[k] = v
    return base

def deadlines(d):
    tx = (d.get("transactions") or [{}])[0]
    try:
        day = dt.date.fromisoformat(str(tx.get("date_utc", ""))[:10])
    except ValueError:
        return
    add = lambda n: (day + dt.timedelta(days=n)).isoformat()
    dl = d["deadlines"]
    # CRD Art 9: 14 days (from contract for digital content/services); Art 10: +12 months if not informed.
    dl["withdrawal_period_end"] = add(14) + " (or " + add(14 + 365) + " if withdrawal info was never given, CRD Art 10)"
    if tx.get("payment_method") == "sepa_direct_debit":
        dl["sepa_unconditional_refund_end"] = add(56) + " (8 weeks from debit, PSD2 Art 76-77 + SEPA Core rulebook)"
    dl["unauthorised_tx_notice_end"] = add(395) + " (13 months from debit, PSD2 Art 71)"
    if tx.get("payment_method") == "card":
        dl["card_chargeback_window_est_end"] = add(120) + " (typical scheme limit; confirm with the issuing bank)"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("case_id")
    ap.add_argument("--from-json")
    a = ap.parse_args()
    folder = ROOT / "cases" / a.case_id
    out = folder / "case_dossier.json"
    if out.exists():
        sys.exit(f"exists: {out}")
    for sub in ("evidence", "drafts", "outbox", "screenshots"):
        (folder / sub).mkdir(parents=True, exist_ok=True)
    d = copy.deepcopy(json.loads((ROOT / "templates/case_dossier.template.json").read_text()))
    if a.from_json:
        merge(d, json.loads(Path(a.from_json).read_text()))
    d["case_id"] = a.case_id
    d["created_utc"] = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    deadlines(d)
    out.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    print(out)

if __name__ == "__main__":
    main()
