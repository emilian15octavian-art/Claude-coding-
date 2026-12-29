---
name: site-release
description: Takes a finished change on the band's website from the work branch to the live site safely. Use when DIP says "release", "release <commit>", "yes" to a release question, or when site work is finished and needs to go live. Not for social posts, the brain repo, or docs-only changes.
---

# Release the site

Repo: GitLab checkout `/workspace/gl-site`, work branch `ccr-31f08bec-3on9cf`, live branch `main`. Never from GitHub.

1. **Quick checks first** on the parts you changed (`npm run check:<name>`), then commit.
2. **Bring in the others:** `git fetch gitlab`; merge new commits of the work branch and `main`.
3. **Full gate, in the background:** `bash .claude/tools/release-gate.sh <commit>` (10 to 15 minutes). It must say `check exit 0 · sim exit 0` and every check passed. Red: fix the cause and run it again. Never skip or weaken a check.
4. **Push the work branch**, never forced.
5. **Ask DIP one question** that names the commit and what fans will notice. A yes counts for that commit only; a new commit needs a new yes.
6. **Release:** `git merge-base --is-ancestor gitlab/main <commit>`, then `git push gitlab <commit>:refs/heads/main`.
7. **Prove it is live:** `bash .claude/tools/post-deploy.sh <short> /en/<changed page>/`, then look at the changed page itself.
8. **Tell** DIP in two lines, tell the site chat, add a line to `.claude/memory/SESSIONS.md`.

If something breaks live: tell DIP at once, revert with a new commit, same gate.

## Examples
- Good: "Release a3227c1? Fans see the new daily card; nothing else changes."
- Good: "Live and checked: all pages open, the Save button reads well in light mode."
- Bad: "Pushed to main, should be fine." (no gate result, no yes, no look at the page)
