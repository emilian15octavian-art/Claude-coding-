# Phase 5 - Ship

## Check it is ours

Run [originality-check.md](originality-check.md) first. Fix every **Stop** and **Redo**
before grading, and keep its asset list for the README credits.

## Grade it cold

Launch the cold evaluator (brief in [agent-briefs.md](agent-briefs.md)). It gets the
brief and the evaluation questions verbatim, and nothing about how the work was made. It
scores each question 1-10, gives an overall score and a ranked list of fixes.

Then:

1. Tell the user the score and the top fixes, honestly, including praise worth keeping.
2. Separate **bugs** (fix them) from **taste calls** (the user decides).
3. Fix, verify, redeploy.
4. **Re-grade with a fresh evaluator.** On one project the second grade went from 7.5 to 8 and
   found three deeper logic bugs the first never reached.

If the user set a score to reach, judge with [quality-bar.md](quality-bar.md) and stop where it says.

## Film (optional)

If the user wants a launch film or a demo that plays itself, follow [launch-film.md](launch-film.md)
once the grade is settled, so it shows the final build.

## Repo

- Delete starter cruft (Vite's `App.css`, `react.svg`, `vite.svg`), name the package.
- **Commit messages**: engineering language only. If earlier messages claimed design
  work, rewrite them with `git filter-branch --msg-filter` and force-push - only on a repo
  with no collaborators, and only with the user's go-ahead.
- Make it public when the user is ready to submit; set description and homepage.

## README

- One line on what it is, and the live link
- The scenario it demos
- **A demo script table** (step / do this / what to watch for) - a PM can run it unaided
- What's beyond the brief
- Design decisions worth knowing
- **Credits**: design, art direction and UX - the user, by name. Frontend implementation -
  the AI coding tool, working from their designs. Note that the Figma file is the source
  of truth for every token and component.
- Stack, file map, how to run

## Handover

- Add the live URL to the Figma cover.
- **Verify the deployed bundle**: fetch the live JS, grep for the strings your last fixes
  added, and confirm no emoji.
- Remind the user of anything only they can do (Figma share setting "Anyone with the link
  can view" has no API).
- Give the final links: Figma, prototype, repo. Save the final state to memory.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
