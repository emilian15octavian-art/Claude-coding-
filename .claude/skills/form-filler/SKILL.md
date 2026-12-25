---
name: form-filler
description: Completes and signs forms for DIP - PDFs, Word files, scans and web applications - using the private profile, so DIP only checks or signs. Use whenever a form, application, declaration, complaint template or anything with blanks, tick boxes or a signature line appears, in any chat.
---
# Form filler

DIP's standing rule (25 Dec 2026): every form reaches DIP fully completed with their details. They only sign, and only when a real signature is needed. Never hand back a blank form or ask for a detail the profile or the record already has.

## Private data
- Details and the signature source are in the private Google Doc titled `PRIVATE - Form profile`. Read it through the Google Docs connector. Work in the scratchpad.
- This repository is public: no details, signature, filled form or `spec.json` here. The script refuses to write inside a git folder.
- Do not repeat the CNP, address or phone in chat, alerts or messages to other chats.

## Steps
1. **Get the official blank** from the authority's own mail or site. Read all of it, including the notes on signature, annexes and deadline.
2. **List the fields:** `python3 .claude/skills/form-filler/scripts/form.py fields blank.pdf`
3. **Fill** from the profile and the record with a `spec.json` (format at the top of the script): `form.py fill blank.pdf spec.json out.pdf`. No fillable fields (flat PDF or scan): use `text` positions. Word form: fill it with python-docx, or remake it with the same headings.
4. **Declarations:** tick only what the record proves. Ask DIP about any statement on their own responsibility that it does not prove.
5. **Sign** by the table below.
6. **Look at it:** render every page (`pdftoppm -r 80 -png`) and check names, amounts, ticks, date, signature and cut-off text. Read the "Left empty" list.
7. **Show DIP the finished file** and where it goes. Submit or send only on DIP's yes for that form. Web portals: fill, stop before submit, show DIP.
8. **Log** what was sent, when, and the next check date in the private case file.

## Signature
| Document | What to do |
|---|---|
| Complaint, claim, request or application DIP asked for, where a scan is accepted | Place the saved signature and today's date. Write DIP's approval in `approved` |
| Asks for a handwritten original | Completed PDF for DIP to print, sign and photograph |
| Asks for a qualified electronic signature (semnătură electronică calificată) | An image is not one. Offer a qualified provider or the paper route; state any cost first |
| Contract, job or video papers, loan, payment order, settlement, giving up a right, power of attorney | Never place it. Explain the document; DIP decides and signs |

The saved signature is only for DIP's own forms. Never copy anyone else's signature, and never backdate.

## Tools compared (25 Dec 2026)
The script uses `pypdf` and `reportlab`: installed, offline, free. The built-in `pdf` and `docx` skills cover odd files. GitHub search for form-filling projects over 400 stars found only a desktop editor and an invoice maker, neither useful here. Do not upload DIP's papers to online PDF sites.
