#!/usr/bin/env python3
"""Chain-of-custody evidence ledger for Legal-Recovery-Swarm.

Stdlib only. One SQLite file (evidence.db) holds:
  evidence   - every file, SHA-256 hashed at intake, append-only
  custody    - hash-chained event log (each row hashes the previous row)
  approvals  - HITL gate: payload hash + who approved + when
  outbound   - sent emails/forms with message-ID / confirmation number
  followups  - 7/14-day escalation schedule

Usage:
  ledger.py init
  ledger.py add CASE_ID FILE [--kind screenshot|receipt|eml|pdf|tos|bank|other] [--note TEXT] [--source URL]
  ledger.py list CASE_ID
  ledger.py verify [CASE_ID]             re-hash files + check custody chain
  ledger.py request-approval CASE_ID ACTION PAYLOAD_FILE
  ledger.py approve APPROVAL_ID --typed APPROVE
  ledger.py check-approval APPROVAL_ID PAYLOAD_FILE   exit 0 only if approved AND payload unchanged
  ledger.py log-outbound CASE_ID CHANNEL RECIPIENT APPROVAL_ID [--message-id ID] [--ref REF]
  ledger.py schedule CASE_ID OUTBOUND_ID [--days 7 14]
  ledger.py due [--today YYYY-MM-DD]
  ledger.py close-followup FOLLOWUP_ID --status replied|escalated|cancelled
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = Path(os.environ.get("LEGAL_SWARM_DB", ROOT / "evidence.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS evidence (
  id INTEGER PRIMARY KEY,
  case_id TEXT NOT NULL,
  path TEXT NOT NULL,
  kind TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  source TEXT,
  note TEXT,
  captured_utc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS custody (
  id INTEGER PRIMARY KEY,
  ts_utc TEXT NOT NULL,
  case_id TEXT NOT NULL,
  event TEXT NOT NULL,
  detail TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  row_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY,
  case_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_path TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  requested_utc TEXT NOT NULL,
  approved_utc TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS outbound (
  id INTEGER PRIMARY KEY,
  case_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  approval_id INTEGER NOT NULL REFERENCES approvals(id),
  message_id TEXT,
  ref TEXT,
  sent_utc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY,
  case_id TEXT NOT NULL,
  outbound_id INTEGER NOT NULL REFERENCES outbound(id),
  due_date TEXT NOT NULL,
  step TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
);
CREATE TRIGGER IF NOT EXISTS evidence_no_update BEFORE UPDATE ON evidence
BEGIN SELECT RAISE(ABORT, 'evidence is append-only'); END;
CREATE TRIGGER IF NOT EXISTS evidence_no_delete BEFORE DELETE ON evidence
BEGIN SELECT RAISE(ABORT, 'evidence is append-only'); END;
CREATE TRIGGER IF NOT EXISTS custody_no_update BEFORE UPDATE ON custody
BEGIN SELECT RAISE(ABORT, 'custody log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS custody_no_delete BEFORE DELETE ON custody
BEGIN SELECT RAISE(ABORT, 'custody log is append-only'); END;
"""

GENESIS = "0" * 64


def now() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def custody(con, case_id: str, event: str, detail: dict) -> str:
    row = con.execute("SELECT row_hash FROM custody ORDER BY id DESC LIMIT 1").fetchone()
    prev = row["row_hash"] if row else GENESIS
    ts = now()
    body = json.dumps(detail, sort_keys=True, ensure_ascii=False)
    row_hash = hashlib.sha256(f"{prev}|{ts}|{case_id}|{event}|{body}".encode()).hexdigest()
    con.execute(
        "INSERT INTO custody(ts_utc,case_id,event,detail,prev_hash,row_hash) VALUES(?,?,?,?,?,?)",
        (ts, case_id, event, body, prev, row_hash),
    )
    return row_hash


def cmd_init(a):
    con = connect()
    con.commit()
    print(f"ledger ready: {DB}")


def cmd_add(a):
    p = Path(a.file).resolve()
    if not p.is_file():
        sys.exit(f"not a file: {p}")
    con = connect()
    digest = sha256_file(p)
    dup = con.execute("SELECT id FROM evidence WHERE case_id=? AND sha256=?", (a.case_id, digest)).fetchone()
    if dup:
        print(f"already logged as evidence #{dup['id']} ({digest})")
        return
    cur = con.execute(
        "INSERT INTO evidence(case_id,path,kind,sha256,bytes,source,note,captured_utc) VALUES(?,?,?,?,?,?,?,?)",
        (a.case_id, str(p), a.kind, digest, p.stat().st_size, a.source, a.note, now()),
    )
    custody(con, a.case_id, "evidence.add", {"evidence_id": cur.lastrowid, "sha256": digest, "path": str(p)})
    con.commit()
    print(f"evidence #{cur.lastrowid}  sha256={digest}  {p.name}")


def cmd_list(a):
    con = connect()
    for r in con.execute("SELECT * FROM evidence WHERE case_id=? ORDER BY id", (a.case_id,)):
        print(f"#{r['id']:<4} {r['kind']:<10} {r['captured_utc']}  {r['sha256'][:16]}…  {Path(r['path']).name}")


def cmd_verify(a):
    con = connect()
    bad = 0
    q = "SELECT * FROM evidence" + (" WHERE case_id=?" if a.case_id else "")
    for r in con.execute(q, (a.case_id,) if a.case_id else ()):
        p = Path(r["path"])
        if not p.exists():
            print(f"MISSING  #{r['id']} {p}")
            bad += 1
        elif sha256_file(p) != r["sha256"]:
            print(f"ALTERED  #{r['id']} {p}")
            bad += 1
    prev = GENESIS
    for r in con.execute("SELECT * FROM custody ORDER BY id"):
        expect = hashlib.sha256(
            f"{prev}|{r['ts_utc']}|{r['case_id']}|{r['event']}|{r['detail']}".encode()
        ).hexdigest()
        if r["prev_hash"] != prev or r["row_hash"] != expect:
            print(f"CHAIN BROKEN at custody #{r['id']}")
            bad += 1
            break
        prev = r["row_hash"]
    print("OK: all files match their hashes and the custody chain is intact" if not bad else f"{bad} problem(s)")
    sys.exit(1 if bad else 0)


def cmd_request_approval(a):
    p = Path(a.payload_file).resolve()
    con = connect()
    digest = sha256_file(p)
    cur = con.execute(
        "INSERT INTO approvals(case_id,action,payload_path,payload_sha256,requested_utc) VALUES(?,?,?,?,?)",
        (a.case_id, a.action, str(p), digest, now()),
    )
    custody(con, a.case_id, "approval.request", {"approval_id": cur.lastrowid, "action": a.action, "sha256": digest})
    con.commit()
    print(f"approval #{cur.lastrowid} pending for '{a.action}'. Show the user {p} and wait for the word APPROVE.")


def cmd_approve(a):
    if a.typed != "APPROVE":
        sys.exit("refused: the user must type exactly APPROVE")
    con = connect()
    r = con.execute("SELECT * FROM approvals WHERE id=?", (a.approval_id,)).fetchone()
    if not r or r["status"] != "pending":
        sys.exit("no pending approval with that id")
    if sha256_file(Path(r["payload_path"])) != r["payload_sha256"]:
        sys.exit("refused: the payload changed after it was shown; request a new approval")
    con.execute("UPDATE approvals SET status='approved', approved_utc=? WHERE id=?", (now(), a.approval_id))
    custody(con, r["case_id"], "approval.granted", {"approval_id": a.approval_id})
    con.commit()
    print(f"approval #{a.approval_id} granted")


def cmd_check_approval(a):
    con = connect()
    r = con.execute("SELECT * FROM approvals WHERE id=?", (a.approval_id,)).fetchone()
    ok = bool(r) and r["status"] == "approved" and sha256_file(Path(a.payload_file)) == r["payload_sha256"]
    print("APPROVED" if ok else "NOT APPROVED (missing, pending, or payload changed)")
    sys.exit(0 if ok else 2)


def cmd_log_outbound(a):
    con = connect()
    r = con.execute("SELECT status FROM approvals WHERE id=?", (a.approval_id,)).fetchone()
    if not r or r["status"] != "approved":
        sys.exit("refused: no granted approval for this outbound action")
    cur = con.execute(
        "INSERT INTO outbound(case_id,channel,recipient,approval_id,message_id,ref,sent_utc) VALUES(?,?,?,?,?,?,?)",
        (a.case_id, a.channel, a.recipient, a.approval_id, a.message_id, a.ref, now()),
    )
    custody(con, a.case_id, "outbound.sent", {"outbound_id": cur.lastrowid, "recipient": a.recipient,
                                              "message_id": a.message_id, "ref": a.ref})
    con.commit()
    print(f"outbound #{cur.lastrowid} logged")


def cmd_schedule(a):
    con = connect()
    today = dt.date.today()
    for d in a.days:
        step = "reminder" if d < 14 else "escalate-to-regulator"
        con.execute("INSERT INTO followups(case_id,outbound_id,due_date,step) VALUES(?,?,?,?)",
                    (a.case_id, a.outbound_id, (today + dt.timedelta(days=d)).isoformat(), step))
    custody(con, a.case_id, "followup.schedule", {"outbound_id": a.outbound_id, "days": a.days})
    con.commit()
    print(f"scheduled follow-ups at +{a.days} days")


def cmd_due(a):
    con = connect()
    today = a.today or dt.date.today().isoformat()
    rows = con.execute(
        "SELECT f.*, o.recipient, o.channel FROM followups f JOIN outbound o ON o.id=f.outbound_id "
        "WHERE f.status='open' AND f.due_date<=? ORDER BY f.due_date", (today,)).fetchall()
    for r in rows:
        print(f"followup #{r['id']} case={r['case_id']} due={r['due_date']} step={r['step']} -> {r['recipient']} ({r['channel']})")
    if not rows:
        print("nothing due")


def cmd_close_followup(a):
    con = connect()
    r = con.execute("SELECT case_id FROM followups WHERE id=?", (a.followup_id,)).fetchone()
    if not r:
        sys.exit("no such follow-up")
    con.execute("UPDATE followups SET status=? WHERE id=?", (a.status, a.followup_id))
    custody(con, r["case_id"], "followup.close", {"followup_id": a.followup_id, "status": a.status})
    con.commit()
    print(f"follow-up #{a.followup_id} -> {a.status}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("init").set_defaults(f=cmd_init)
    p = sp.add_parser("add"); p.add_argument("case_id"); p.add_argument("file")
    p.add_argument("--kind", default="other",
                   choices=["screenshot", "receipt", "eml", "pdf", "tos", "bank", "chat", "other"])
    p.add_argument("--note"); p.add_argument("--source"); p.set_defaults(f=cmd_add)
    p = sp.add_parser("list"); p.add_argument("case_id"); p.set_defaults(f=cmd_list)
    p = sp.add_parser("verify"); p.add_argument("case_id", nargs="?"); p.set_defaults(f=cmd_verify)
    p = sp.add_parser("request-approval"); p.add_argument("case_id"); p.add_argument("action")
    p.add_argument("payload_file"); p.set_defaults(f=cmd_request_approval)
    p = sp.add_parser("approve"); p.add_argument("approval_id", type=int); p.add_argument("--typed", required=True)
    p.set_defaults(f=cmd_approve)
    p = sp.add_parser("check-approval"); p.add_argument("approval_id", type=int); p.add_argument("payload_file")
    p.set_defaults(f=cmd_check_approval)
    p = sp.add_parser("log-outbound"); p.add_argument("case_id"); p.add_argument("channel")
    p.add_argument("recipient"); p.add_argument("approval_id", type=int)
    p.add_argument("--message-id"); p.add_argument("--ref"); p.set_defaults(f=cmd_log_outbound)
    p = sp.add_parser("schedule"); p.add_argument("case_id"); p.add_argument("outbound_id", type=int)
    p.add_argument("--days", type=int, nargs="+", default=[7, 14]); p.set_defaults(f=cmd_schedule)
    p = sp.add_parser("due"); p.add_argument("--today"); p.set_defaults(f=cmd_due)
    p = sp.add_parser("close-followup"); p.add_argument("followup_id", type=int)
    p.add_argument("--status", required=True, choices=["replied", "escalated", "cancelled"])
    p.set_defaults(f=cmd_close_followup)
    a = ap.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
