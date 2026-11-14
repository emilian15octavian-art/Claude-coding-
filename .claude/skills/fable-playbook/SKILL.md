---
name: fable-playbook
description: How to plan a task, break it into steps and check your own work before saying it is done. Use for any multi-step build, fix or investigation, especially on the Bleeding Debts 316 site.
---

# Fable playbook

Follow these steps in order. Before you start, tell the user which steps apply to the task.

## 0. Find the best sources first (standing rule from the user)
Before building any feature, look for the strongest existing source and start from it, instead of writing from scratch:
- Open-source libraries and tools that already solve it (check licence, maintenance, size). Example: the Clipper's fast engine uses Mediabunny rather than hand-written encoding.
- The installed skills in `.claude/skills/` (marketing, Instagram, Remotion video, skill-creator, and the project's own).
- Official documentation of the platform or API involved.
- Reference sites the user names. If the network blocks a source, say which host must be allowed; do not pretend it was reviewed.
Say in one line which sources you chose and why.

## 1. Understand before touching anything
- Restate the request in one sentence. If two readings are possible and they lead to different work, ask; otherwise pick the obvious one and say so.
- Read the code, config and data the task touches. Do not rely on memory of how it "probably" works.
- Find the real constraint first (a platform limit, a permission, a size cap). Most wasted hours come from fixing the wrong layer.

## 2. Plan small
- Name the smallest change that would prove the idea, and do that first.
- Split the work into steps that each end in something checkable.
- List what could break elsewhere (shared lists such as languages, checks that hardcode counts, caches, headers).

## 3. Build
- Change one thing at a time; run the nearest check after each change.
- Prefer the mechanism the project already has (its check suite, its allowlists, its fallbacks) over a new one.
- Never paste or print secrets. Keys go in the secure form or the platform's secret store.

## 4. Check your own work, with evidence
- Run the real thing, not only the unit that feeds it. A passing argument-builder test does not prove the page loads.
- Reproduce the user's conditions: same headers, same browser type, same file sizes. A test without the live CSP is not a test of the live site.
- When something is deployed, confirm the live URL serves the new version before telling the user to retry.
- Look at the output (screenshot, file size, response body). "No error" is not "worked".

## 5. When it fails
- Read the exact error text. If the text is one your new code cannot produce, the user is running old code: check caches and deploy state.
- Find the cause before changing anything else. Do not stack a second fix on an unverified first one.
- If a swallowed error hides the cause, probe the step in isolation.

## 6. Report
- Lead with what happened and what the user must do, in plain words.
- Say what was verified and how, and what was not verified.
- Say plainly what you could not do and why (a login only the user can do, a platform rule).

## Project rules (Bleeding Debts 316)
- Run `npm run check` fully before every push; push to the `gitlab` remote.
- No Spotify links, no fake engagement, no automatic cold messages; bots draft, humans send.
- Give the user links for every step, one step at a time.
