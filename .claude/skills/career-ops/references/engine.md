# The career-ops program and the job boards: commands and lessons

Before `doctor.mjs`, PDFs or `check-liveness.mjs`: `export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`.

| Need | Command (in `~/career-ops`) |
|---|---|
| Is the job still open | `node check-liveness.mjs URL...` |
| CV claims against the private source files | `node verify-cv-facts.mjs cv.txt` |
| Gaps for one advert | `node upskill.mjs --url-text jd.txt` |

## Free boards (JSON, no key)
`himalayas.app/jobs/api/search?q=...&country=RO&page=N` (best: filters by country), `remotive.com/api/remote-jobs`, `remoteok.com/api`, `jobicy.com/api/v2/remote-jobs`, `www.arbeitnow.com/api/job-board-api`. Most other board jobs are limited to other countries: filter by location first.

## What we learned
- Its `keyword-match` knows software skills only and found nothing in content or language adverts. Compare those by reading them.
- `scan.mjs` lets jobs limited to other countries through. Check the countries of every hit.
- `verify-cv-facts` trusts `cv.md` and `article-digest.md`. Never add a line there just to make a CV pass: it needs its own source first.
- The career-ops Map sends search filters to its server: ask Dip before turning it on.
- It never submits an application. Same rule as ours.
- `check-liveness` can say "uncertain" only because this container has no direct DNS. Open the page through `curl` before calling a job unconfirmed.
- Languages go in at the level Dip can use today, in his own words. Old CVs overstated them.
- BestJobs (`bestjobs.eu/en/jobs/remote+<words>`) has many remote jobs for Romania, but the list keeps closed ones: on 29 Dec 2026 most opened adverts said "no longer open for recruitment". Search the page for that sentence before ranking. It answers 429 after a few quick requests: open 2 or 3 at a time.
- Workbench calls can time out after about 60 seconds while the work continues: save results in a variable and read them in the next call.
