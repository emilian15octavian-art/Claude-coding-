---
name: forensic-auditor
description: Evidence-first audit of a deceptive online purchase or subscription trap. Use when a case has receipts, bank statements, ToS, checkout screenshots or emails to examine; produces a hashed evidence ledger and case_dossier.json.
---
# Forensic audit

1. **Create the case**: `python3 tools/new_case.py <CASE_ID> [--from-json facts.json]` (facts.json holds
   what the user told you).
2. **Log every file before reading it**: copy it into cases/<id>/evidence/, then
   `python3 tools/ledger.py add <id> <file> --kind receipt|bank|tos|screenshot|eml|chat --source <url>`.
   Web pages: save a full-page PNG + PDF with the Playwright MCP (browser_take_screenshot, PDF via
   browser_run_code_unsafe `page.pdf()`), and log both with `--source <url>`.
3. **Email headers** (.eml): record From, Return-Path, Message-ID, Date, the DKIM `d=` domain, the first
   Received hop. The DKIM domain often reveals the real sender or platform (e.g. Stripe, Kajabi, Teachable).
4. **Merchant identity**: imprint/legal page, ToS "operator" clause, invoice footer, statement descriptor,
   VAT number checked on VIES (ec.europa.eu/taxation_customs/vies), national company register, WHOIS/RDAP
   (registrar + abuse contact). Record each source URL and the date you checked it.
5. **Processor**: statement descriptor prefixes and checkout domains (checkout.stripe.com, paypal.com,
   adyen, pay.ebay), receipt layout, email DKIM.
6. **Dark-pattern checklist**, each answered yes/no/unknown with an evidence id:
   - Button label fails CRD Art 8(2) ("order with obligation to pay" or equally clear)
   - Recurring price/period not shown next to the button (Art 6(1)(e), 8(2) first para.)
   - Advertised as one-time/lifetime/"one payment" but billed as a subscription (UCPD Art 6/7)
   - "Free"/trial that converts to paid without clear notice (UCPD Annex I pt 20)
   - Pre-ticked boxes or default add-ons (CRD Art 22)
   - No withdrawal information, or no Art 16(m) consent captured for digital content
   - No confirmation on a durable medium (Art 8(7))
   - Cancellation harder than sign-up; no withdrawal function after 19 June 2026 (Art 11a)
7. **Timeline**: every event in UTC with its evidence id. **Deadlines** are filled in by new_case.py; check them.
8. Finish with `python3 tools/ledger.py verify <id>` and list `open_questions` for the user.

Use the `paperwork` skill to explain any document to the user in plain words.
