---
name: ship-site
description: Check, commit and push a change to the live Bleeding Debts 316 site. Use every time site, worker, admin or tool files changed and the work is ready to go live.
---

# Ship the site

1. Run `npm run check` and read the last lines. It must say `15/15 checks passed` (the number grows when checks are added). If one fails, open `reports/summary.md`, fix the cause, and run it again. Never push on a failing check and never weaken a check to get green.
2. `git status --short` and stage only the files that belong to this change.
3. Commit with a one-line summary of what changed for the band, then the attribution trailer given in the session. No model names in the message.
4. Push to both remotes: `git push -q gitlab HEAD:main` then `git push -q codeberg HEAD:main`. GitLab is the main repository; Cloudflare builds and deploys from it by itself. GitHub is not used for the live site.
5. Tell the user it is pushed and that the live site updates a few minutes later. Say "live" only after you have seen it on the live URL.

Work that was done in the old GitHub copy is not live. Bring it over with `git fetch https://github.com/<owner>/<repo>.git main:refs/remotes/gh/main`, then check out only the files of that change, and check that the live side did not change the same files since.
