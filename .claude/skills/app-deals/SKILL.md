---
name: app-deals
description: Finds real promotions, free trials and student offers for premium apps (CapCut Pro, Canva, Adobe, Filmora, AI, music and video tools) and tracks when they end. Use when DIP asks about a promo, discount, free premium, trial or subscription, before paying for any app, and in sale seasons such as Black Friday, Christmas, New Year and back to school.
license: MIT
---
# App deals for DIP

Current list: `docs/APP_DEALS.md`. Facts: `data/deals.json`. The daily job `app-deals` watches official pages without tokens and writes news into one GitHub issue.

## When asked
1. Read `docs/APP_DEALS.md` first. Search only for what is missing or older than 7 days.
2. One search round: the app + month + "official", the student offer for Romania, and a free tool that does the same job.
3. Believe the maker's own page or the price shown in the app. Coupon sites contradict each other: never pass on their codes or percentages as fact. If the official page was not read, write `"evidence": "search"` and say so.
4. Update `data/deals.json` (end date, catch, source, date checked), run `node scripts/deals/deals.mjs --offline`, commit.
5. Answer in this order: is there an offer now, what it costs after, last day, what to tap, is it worth it.

## Rules
- DIP starts every trial and payment. Never enter a card, sign up or accept terms for DIP.
- Card needed? Give the exact cancel-by date, 2 days before renewal, and offer a calendar reminder.
- A trial works once per account. Start it when the videos are ready to edit, not before. No second accounts to repeat a trial.
- Never: cracked or "mod" apps, shared or resold accounts, code generators, someone else's student status. They steal accounts and break the terms.
- Check first whether something we already have does it (`docs/TOOLBELT.md`, the site studio, CapCut free).
- This repo is public: no account names, cards or personal details here.

## Seasons
Black Friday (from about 10 November) usually has the biggest cuts. Then Christmas, New Year, and student offers from mid-August to mid-October. Outside them, wait if the need is not urgent.
