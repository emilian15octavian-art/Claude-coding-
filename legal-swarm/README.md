# Legal-Recovery-Swarm

A toolkit for investigating a deceptive online purchase, keeping hashed evidence, drafting EU-law refund
notices, and running disputes, with a human approval gate before anything leaves the machine.

## Layout
| Path | What |
|---|---|
| `.claude/agents/` | forensic-auditor, eu-legal-drafter, portal-form-runner, outreach-dispatcher |
| `.claude/skills/` | forensic-auditor, ebay-payment-specialist, **paperwork** (MIT, mvplab-ai), **cite-check** (MIT, Lawgent) |
| `tools/ledger.py` | evidence.db: SHA-256 intake, append-only + hash-chained custody log, approvals, outbound, follow-ups |
| `tools/new_case.py` | creates cases/<id>/ + case_dossier.json, computes statutory deadlines |
| `tools/bundle.py` | numbered exhibits under a size limit + timeline + manifest |
| `tools/portal_runner.py` | fills forms (Playwright field map, or browser-use agent) and stops before submit |
| `legal/STATUTE_MAP.md` | CRD / UCPD / Omnibus / PSD2 / scheme rules / ECC-Net + ADR routing |
| `.mcp.json` | playwright, filesystem, sqlite MCP servers (Gmail comes from the connected Gmail connector) |

## Setup
```bash
cd legal-swarm
python3 -m venv .venv && .venv/bin/pip install browser-use playwright   # tested: browser-use 1.0.12, playwright 1.65.3
python3 tools/ledger.py init
```

## Vetting of the requested open-source repos (9 Dec 2026)
| Repo | Verdict |
|---|---|
| WenzhuoXu/lawgent (MIT) | **Used**: the `cite-check` skill was copied in. The full app (Qdrant RAG, 40 sources) is optional and not installed |
| mvplab-ai/paperwork (MIT) | **Used**: the `paperwork` skill was copied in; scanned, no network or exec calls |
| mikhashev/law7 (AGPL-3.0) | **Not used**: it indexes **Russian** law only, so it is no help for EU statutes. Use EUR-Lex through cite-check instead |
| api-evangelist/porters | **Not used**: a README-only profile of one company's API; it holds no chargeback/compliance schemas |
| browser-use | **Installed** in .venv (1.0.12) |
