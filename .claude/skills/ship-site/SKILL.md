---
name: ship-site
description: Check, commit and push a change to the live Bleeding Debts 316 site. Use every time site, worker, admin or tool files changed and the work is ready to go live.
---

# Ship the site

1. Run `npm run check` and read the last lines. It must say every check passed (18 at the time of writing). If one fails, open `reports/summary.md`, fix the cause, and run it again. Never push on a failing check and never weaken a check to get green.
2. `git status --short` and stage only the files that belong to this change.
3. Commit with a one-line summary of what changed for the band, then the attribution trailer given in the session. No model names in the message.
4. Push to both remotes: `git push -q gitlab HEAD:main` then `git push -q codeberg HEAD:main`. GitLab is the main repository; Cloudflare builds and deploys from it by itself. GitHub is not used for the live site.
5. Confirm it is live before saying so: `curl -sS https://claude-coding.bleedingdebts316.workers.dev/version.json` and compare `commit` with `git rev-parse HEAD`. The deploy takes a few minutes; poll in a background loop (20 s apart, up to 25 minutes: Cloudflare builds sometimes take 20), never with a foreground sleep. If the commit does not change, the deploy gate failed: run `npm run check:deploy` locally to see why.
5b. (Before step 5's push) also run `npm run hive:sim` after the build: the simulated 🛡️ Guard squad (Merge watcher, Optimiser, Improver, Sentinel, SEO auditor) must report all clear; fix what it finds first.
6. Run the hive's 🔭 Merge watcher on the new release and fix what it finds before moving on:
   `curl -sS -m 60 -X POST -H "Content-Type: application/json" -d '{}' $U/api/fans/admin/merge-watch` (U = the live site). It checks every main page, every file they link to, the game scoreboards and comfort/accessibility rules (from axe-core and html-validate), and files problems on the Claude desk. For a deeper pass run `node scripts/tools/live-audit.mjs` (open-source Playwright browser audit).
7. Tell the user what is live. The admin page shows the same version under 🤖 Claude desk.

What the checks are (all open source): ESLint (`check:lint`, undefined names and dead code), fast-check (`check:fuzz`, thousands of random inputs; add a property when you add logic with numbers, times or limits), Playwright against the real worker (`check:admin`, logs in and uses the admin page; add a step when you add an admin feature), plus html-validate, axe, cspell and the worker simulation. If the push is rejected, another session pushed first: `git fetch gitlab main && git rebase gitlab/main`, run the checks again, push.

Work that was done in the old GitHub copy is not live. Bring it over with `git fetch https://github.com/<owner>/<repo>.git main:refs/remotes/gh/main`, then check out only the files of that change, and check that the live side did not change the same files since.

## Always check every feature (the band's standing rule)
Every release, no exceptions: `npm run check` (all 22 checks, including every game, the Today widget with compass and altitude, the fan pass and survey, Mr. D.O.M., the admin page) + `npm run hive:sim` before the push; after the deploy, the live 🔭 Merge watcher and `node scripts/tools/live-audit.mjs`. When something breaks for the band on their phone (like the compass once did), first add a check that catches it, then fix it, so it can never come back unnoticed.

