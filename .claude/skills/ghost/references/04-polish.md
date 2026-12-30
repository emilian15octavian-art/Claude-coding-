# Phase 4 - Polish

Run these in order. Each is an agent with a brief from [agent-briefs.md](agent-briefs.md);
run independent ones in parallel only when their files don't overlap.

## 1. Feature completeness (optional, user's call)

Make the app feel like a product, not a demo rail: profile, settings, detail sheets,
undo, filters, empty states. Keep the scenario path untouched. One agent per file set.

## 2. Motion pass

A motion designer agent adds micro-interactions across the app: sheet drag-to-dismiss
(scroll-aware), animated numbers on money, a shared-layout tab indicator, screen
transitions, mount-only list staggers, press feedback. Shared motion tokens in one file.
Hard rule: single-pass, transform and opacity, nothing flashing.

Give the agent 6-10 references first: `find-refs.mjs designs --section Motion` or
`--tag "Micro interaction"` with the component words (sheet, tab, number, button). Read the
descriptions, watch only the few that fit, and drop anything that loops or flashes.
For how to build each one, search [Modern Web Guidance](web-guidance.md).
On a landing page, take tokens and recipes from [landing-techniques.md](landing-techniques.md).

The motion designer cannot see its own work if the browser pane is hidden. **Ask the
user to check motion on a real device** - it's the one thing no agent can verify.

**Then check what never stops.** Motion nobody can see still drains the battery. On the
running site, load `scripts/motion-check.js` into the page and call `await motionCheck()`. It
visits five points down the page and lists animations running off screen, animations that
never end, and frame loops still going while the page is idle. Aim for an empty list and 0
frames. Pause CSS animations with an `IntersectionObserver`; for a canvas, cancel its
`requestAnimationFrame`, because pausing CSS doesn't stop it. Then move between screens ten
times and count the page's elements and canvases: a number that keeps climbing is a leak.

## 3. unslop gate

Run `/unslop` on the main screens in **polish mode**. The direction exists and is the
user's; unslop should catch real slop (emoji, arbitrary spacing, inconsistent icons,
hype copy, pulsing elements, fake-looking data) without re-deciding the direction.
Collect any conflict with a deliberate choice and ask the user.
For anything it flags, name the job the element does and imagine it gone. If nothing is
lost, delete it. If something is, make the smallest fix with what the system already has;
don't swap one effect for another. Compare the screens with
the mood-board picks in `studio/references/moodboard/`, not with taste alone.

## 4. UI/UX audit by measurement

Not by eye. For every screen and sheet, in every state:

- `#phone` scrollWidth equals its width; no descendant outside the frame
- No text with scrollWidth > clientWidth unless intentionally truncated
- Nothing important hidden behind the tab bar on first paint (sticky CTAs where needed)
- Every tap target at least 44px (a `.hit44` utility with a sized `::after` lifts small
  controls without moving a pixel)
- Text contrast AA (no body text in the lightest neutral)
- Consistent margins, card padding and gaps across screens
- The phone frame is exactly the device size

Then run the Modern Web Guidance scan on `src` ([web-guidance.md](web-guidance.md)), check
each finding before acting on it, and fix the real ones.

## 5. QA functional sweep

Drive every button, sheet and flow through the dev hook and DOM. Hit-test every primary
CTA with `document.elementFromPoint` at its centre - invisible overlays steal taps (see
lessons). Check console errors, `undefined` / `NaN` / `[object Object]` in the DOM, dead
buttons, and the scenario maths end to end. Also try off-script paths: skip a step, pick
different options, change toggles.

## 6. Regression QA

Anything changed after QA signed off gets its own focused pass. On one project, three of the
worst bugs (a white-screen crash, a stalled poll, a banner naming the wrong winner) were
in code written after the first QA pass.

## 7. Figma sync

Bring Figma in line with what shipped (assets, status bar, copy, any new screens), repair
anything earlier sweeps broke, and confirm zero emoji in the file.

**Gate:** live link, what changed, what could not be verified.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
