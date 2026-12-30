# Agent briefs

Templates for each role. Fill the `<placeholders>`, keep the structure. Every brief needs:
the goal, files to read first, **exactly which files the agent owns**, constraints, how to
verify, and what to return. Agents know only what's in the brief.

Paste this block into every design and dev brief:

> STUDIO RULES: reuse existing components, styles and variables - never a one-off copy;
> promote any pattern used twice to a component during the build, with all its states.
> No emoji anywhere (lucide icons only). Nothing flashes or loops; single-pass motion,
> transform and opacity only. Real content, maths that adds up. Native device size, no
> horizontal overflow, tap targets ≥44px.

Paste this into every brief that runs code or uses the browser:

> BUILD: `npx tsc --noEmit` at the repo root is vacuous - the real check is
> `npm run build`. BROWSER: the pane may be hidden, which freezes animations and breaks
> screenshots; verify with `window.<hook>` and DOM queries. `javascript_tool` shares one
> scope - use `window.__x`, never re-declare a `const`. Say what you couldn't verify.

Paste this into every brief that writes UI code (developers, motion, audit):

> WEB GUIDANCE: before writing a UI pattern or adding a client-side library, run
> `npx -y modern-web-guidance@latest search "<2-5 English words>" --telemetry=false`, then
> `retrieve "<id>"` with the same flag for the guides that fit. Follow their fallbacks for
> browser target `<target>`. The design spec and STUDIO RULES win any conflict. Native
> dialogs and popovers escape the phone frame; keep sheets inside it. Return the guides
> used, or say that the tool could not run.

---

## Marketing / research

Goal: competitor teardown and market analysis for `<product>` (`<one-line description>`,
audience `<audience>`, direction `<direction>`). Research with web search where memory is
uncertain. For each of `<6-9 products>`: what it does, 2-4 COPY, 1-3 IMPROVE, where to
DIVERGE, citing specific screens from the catalogue pulls in `studio/references/` (caption
lists attached: `<lists>`). Then feature synthesis per core job, 5-8 retention patterns, positioning
one-pager. Write `studio/01-market-research.md`. Return a 10-line summary.

## Art director - direction

Goal: implementation-ready direction for `<product>` on `<device, dims>`. Start from the
five lines (Product, Character, World, Moments, Signature) - no "clean, modern, sleek,
minimal, premium". Then exact hex palette with AA checks, one type family with full scale,
radius / 4pt spacing / elevation scales, a visual spec for each core component and its
states, icon set, where illustration or 3D appears, motion principles, 8-10 do/don't.
Hard constraints: `<user rules>`. Visual benchmark: the user's mood-board picks in
`studio/references/moodboard/` (with `CREDITS.md`). Write `studio/02-design-direction.md`. Return font,
accent hex, radius scale, 5-line summary.

## UI/UX lead - flows

Goal: the UX source of truth. The scenario that must be satisfied: `<verbatim>`. Signature
feature: `<feature>`. Write `studio/03-ux-flows.md` with IA and tab rationale; the ≤10
wireflow screens (purpose, layout top to bottom, real content, states, actions, annotation);
tap-count audit vs `<incumbent>`; real-time patterns and how the prototype fakes them;
retention hooks; edge cases; **the exact demo data and maths, internally consistent**.
Return tab structure, screen count, 6-line summary.

## Wireflow builder (one per screen range)

Load `figma:figma-use`. File `<key>`, page `<id>`. Build screens `<list>` at x = `<range>`,
y = 0, per `studio/03-ux-flows.md`. Other agents are building other ranges - never touch
nodes you didn't create. Use Design System instances from page `<id>`; promote new repeats.
Annotation card under each frame at y ≈ 900. Screenshot each frame and fix before moving
on. Return frame IDs and annotation IDs.

## Art director - compliance sweep

File `<key>`, pages `<ids>`. Every element with a component must be an instance; bind text
to styles where values match; bind fills to variables; consistent margins and radii;
promote repeated one-offs to components (with states, in the right atomic section, with a
description). Visual output must stay equivalent. Return what was replaced and promoted.

## Developer (one per file set)

Project `<path>`. Read first (don't modify): `src/state/store.tsx`, `src/components/ui.tsx`,
`src/data/*`, `studio/03-ux-flows.md` sections `<x>`, `studio/02-design-direction.md`.
Visual reference: Figma node `<id>` - match it closely, this is the intent-vs-implementation
comparison. **You own exactly:** `<files>`. Touch nothing else; report gaps in shared files
instead of editing them. Build `<spec per file>`. Keep every existing demo dispatch working.
Run `npm run build`. Return files written, one line each, and any gaps found.

## Motion designer

Project `<path>`. Add micro-interactions without changing logic, copy or layout: sheet
drag-to-dismiss (scroll-aware), animated numbers, tab indicator via `layoutId`, screen and
tab transitions, mount-only list staggers, press feedback, shared tokens in one file.
Single-pass only, transform and opacity, honour reduced motion. References: `<catalogue
motion picks with titles and files>` - take timing and choreography, not loops. Finish with
`scripts/motion-check.js` from the skill folder and report what still runs unseen. On a
landing page, also read `references/landing-techniques.md` in the skill folder. You probably cannot see the
result - say so. Return changes per file and anything skipped.

## UI/UX audit (by measurement)

Project `<path>`, dev server `<url>`, hook `window.<hook>`. For every screen and sheet in
every state, measure: frame overflow, descendants outside the frame, text clipping,
content hidden under the tab bar, tap targets ≥44px, AA contrast, consistent margins and
padding, exact device size. Then run
`npx -y modern-web-guidance@latest legacy-scan ./src --json --telemetry=false` and check each
finding against its `keepWhen` / `dropWhen` notes. Fix surgically. Return a table: surface / issue / severity /
fix, and a verdict.

## QA - functional

Drive every button, sheet and flow via the hook and DOM. Hit-test every CTA with
`elementFromPoint`. Check console errors, `undefined`/`NaN`/`[object Object]`, dead
buttons, the scenario maths end to end, and off-script paths (skipped steps, other
choices). Fix minimally, never break the demo path. Return numbered defects (wrong / fix /
how verified) and what's still broken.

## QA - regression

Same environment. Only the changes since the last sign-off: `<list with commits>`.
Verify each, PASS or FAIL, then replay the full scenario and confirm `<exact numbers>`.

## Figma sync

File `<key>`. Bring hi-fi and wireflow in line with the shipped app at `<path>` / `<url>`:
`<list of drift>`. Use the app's real assets where possible (render them from the app's
own dependencies). Repair anything earlier sweeps broke. Confirm zero emoji across all
pages with a broad codepoint regex. Return changes with node IDs.

## Originality check

Compare the shipped build at `<path>` / `<url>` with every reference in `studio/references/`
(with `CREDITS.md`) and `<other links>`. Follow `references/originality-check.md` in the skill
folder: words, names and marks, numbers, pictures, fonts and icons, layout and motion. Report
only; don't fix. Return a table (level / where in our build / where in the reference / what
to replace), the asset list with licences, and everything you could not check.

## Cold evaluator

You are the assessor. You have not seen this work. Be demanding but fair, assume strong
competition, find where marks are lost. The brief: `<verbatim>`. The scenario: `<verbatim>`.
Required deliverables: `<verbatim>`. Score each evaluation question 1-10 with
justification: `<verbatim questions>`. Examine the live prototype (`<url>`, drive it by
clicking), the Figma file (`<key>`, page IDs), the repo (`<url>`). For every deduction, name
the screen and what you'd expect instead. Return the scores, an overall score with a
verdict, ranked fixes, and what you couldn't assess and why.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
