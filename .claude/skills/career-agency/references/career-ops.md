# career-ops (outside tool, MIT)
Source: https://github.com/career-ops-hq/career-ops, pinned to `d79b37d` (v2.0.0). Checked 25 Dec 2026: MIT licence, `npm audit` 0 known vulnerabilities, no telemetry or `eval` found by search, install scripts skipped. Not checked: every one of its 240+ job-board connectors, and any search for code that reads stored passwords (the repo's shield hook blocks that command). Run holy-ghost before moving the pin.

## Install (each new cloud session)
1. Download `career-ops-private-setup.tgz` from Dip's private Drive folder to the scratchpad.
2. `bash .claude/skills/career-agency/scripts/setup_career_ops.sh <scratchpad>/career-ops <setup.tgz>` (refuses to install inside this public repo).
3. `export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`, then `node doctor.mjs`.

## Use
| Need | Command |
|---|---|
| Scan boards | `node scan.mjs` |
| Is the job still open | `node check-liveness.mjs URL...` |
| CV claims against the private source files | `node verify-cv-facts.mjs cv.txt` |
| Gaps for one advert | `node upskill.mjs --url-text jd.txt` |

## What we learned
- Its `keyword-match` knows software skills only and found nothing in content or language adverts. Compare those by reading them.
- `scan.mjs` lets jobs limited to other countries through. Filter by country: `https://himalayas.app/jobs/api/search?q=...&country=RO&page=N`.
- `verify-cv-facts` trusts `cv.md` and `article-digest.md`. Never add a line there just to make a CV pass: it needs its own source first.
- The career-ops Map sends search filters to its server: ask Dip before turning it on.
- It never submits an application. Same rule as ours.
