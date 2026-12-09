---
name: ebay-payment-specialist
description: Routes cases that involve eBay listings, eBay-linked payments or off-eBay redirects to the right recovery path (eBay Money Back Guarantee, eBay report, PayPal/card/SEPA dispute) and builds the evidence bundle for it.
---
# eBay and payment routing

## Decide the route (check eBay's current policy pages first; record URL + date checked)
1. Paid through eBay checkout, physical item, not received or not as described → **eBay Money Back Guarantee**:
   open a request in eBay Resolution Centre; wait for the seller's response window, then "ask eBay to step in".
2. Digital goods/courses/services, or excluded categories → MBG may not apply: **report the seller** to eBay
   and use the **payment route**.
3. The seller moved you off eBay (paid by bank transfer, PayPal Friends & Family, crypto, an external site) → eBay
   gives no protection: report the seller + **payment route** (card chargeback; PayPal dispute if it was
   Goods & Services; SEPA refund within 8 weeks for a direct debit; PSD2 Art 71 for unauthorised payments).
4. Card paid through eBay and eBay refused → card chargeback is still possible: give the bank eBay's decision
   as proof that you tried to resolve it.

## Evidence bundle (cases/<id>/bundle/)
- `00_timeline.pdf`: one page with the transaction table, events in UTC, evidence ids and SHA-256 values.
- Numbered PNG/JPEG exhibits (listing, checkout, messages, the off-platform redirect, statement line), compressed
  to the size limit of the portal you are uploading to (check the limit on the form; eBay and banks differ).
- The merchant notice + proof it was sent (message-ID from the ledger).
- Build: `python3 tools/bundle.py <case_id> --max-mb <limit>` (writes the files + bundle_manifest.json with hashes).

## eBay API notes
The Post-Order API (cases, inquiries, returns) and the Fulfillment API (orders, payment disputes) need a
developer account and user OAuth. Use them only to **read** order/case data unless the user approves a
mutation (HITL gate). Field names are documented at developer.ebay.com; never invent them.
