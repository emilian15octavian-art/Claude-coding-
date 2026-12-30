---
name: music-agency
description: The Bleeding Debts 316 agency - funding, royalties, grants, contests, radio, press, sponsors and the play-money trading desk. Use when DIP says "agency", asks how to fund the band, what to do next, where the trading or investing agent is, or wants music sent to radio, press or contests.
---

> **First:** skill `music-marketing` (five lines, post shape, our filter); then `music-marketing/references/selling.md`.
# Music agency

1. Run `node scripts/agency/agency.mjs today`. Show the three actions, the first one in bold, nothing else unless asked.
2. Prepare the first action fully: open the official page if the network allows, confirm it is still valid, then write the text or list the documents.
3. For more, use the matching agent in `.claude/agents/`: `agency-director`, `money-scout`, `press-radio-agent`, `trading-desk`, `risk-officer`.
4. When DIP reports a result, record it with `node scripts/agency/agency.mjs set <id> <status> "<note>"`, then commit.

| Need | File |
|---|---|
| Plan | `docs/agency/ROADMAP.md` |
| Opportunities | `data/agency/opportunities.json` |
| Pitches | `docs/agency/outreach/PITCHES.md` |
| Proof that people made the music | `docs/agency/HUMAN_PROOF.md` |
| Trading results | `docs/agency/TRADING_REPORT.md` |

Rules: DIP sends messages, opens accounts, signs and pays. No real trades, casinos, mass mail, fake engagement or tricks against AI checks. This repository is public, so keep personal data out. Posts still go out only through the site hive.
