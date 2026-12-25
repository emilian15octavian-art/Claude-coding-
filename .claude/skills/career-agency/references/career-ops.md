# career-ops: what the career team learned
Install, pinned version, routes and house rules: skill `career-ops`. In a cloud session, restore `career-ops-data.tgz` from Dip's private Drive folder into the home folder first.
Before `doctor.mjs`, PDFs or `check-liveness.mjs`: `export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`.

| Need | Command (in `~/career-ops`) |
|---|---|
| Is the job still open | `node check-liveness.mjs URL...` |
| CV claims against the private source files | `node verify-cv-facts.mjs cv.txt` |
| Gaps for one advert | `node upskill.mjs --url-text jd.txt` |

## What we learned
- Its `keyword-match` knows software skills only and found nothing in content or language adverts. Compare those by reading them.
- `scan.mjs` lets jobs limited to other countries through. Filter by country: `https://himalayas.app/jobs/api/search?q=...&country=RO&page=N`.
- `verify-cv-facts` trusts `cv.md` and `article-digest.md`. Never add a line there just to make a CV pass: it needs its own source first.
- The career-ops Map sends search filters to its server: ask Dip before turning it on.
- It never submits an application. Same rule as ours.
- `check-liveness` can say "uncertain" only because this container has no direct DNS. Open the page through `curl` before calling a job unconfirmed.
- Languages go in at the level Dip can use today, in his own words. Old CVs overstated them.
