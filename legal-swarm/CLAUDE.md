# Legal-Recovery-Swarm: rules for every session in this folder

This is a personal consumer-recovery toolkit for DIP. It is separate from the band website. Not legal advice:
drafts are for DIP to review, and for a lawyer when the amount justifies one.

## HITL gate (never skip it)
- No email is sent, no form is submitted, no API is changed until the exact payload has been shown to the user,
  the user has typed **APPROVE**, `tools/ledger.py approve` has recorded it, and `check-approval` exits 0
  (the payload hash must match what was shown).
- Never solve CAPTCHAs, type passwords or 2FA codes, or click a final submit/pay button yourself.
- Use the sqlite MCP for SELECT only. Writes go through `tools/ledger.py` (append-only triggers + hash chain).

## Evidence
- Log a file with `tools/ledger.py add` before using it. Never edit originals; bundles hold copies.
- Run `tools/ledger.py verify <case>` before any notice goes out.
- `cases/` and `evidence.db` hold personal data and are git-ignored. Never commit or upload them.

## Flow
forensic-auditor → eu-legal-drafter (+ cite-check) → [ebay-payment-specialist if eBay] →
outreach-dispatcher (Gmail draft → APPROVE → send → 7/14-day follow-ups) → portal-form-runner (ECC-Net/ADR/bank, stops before submit).
Law reference: legal/STATUTE_MAP.md. The EU ODR platform is closed (since 20 July 2025): never use it.
