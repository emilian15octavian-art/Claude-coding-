# Lessons

Every item here cost real time on a real project. Each one is the symptom, the cause, and the fix.

## Verification

**"Type-clean" that checks nothing.** `npx tsc --noEmit` at the root of a Vite project
exits 0 no matter what: the root `tsconfig.json` is a solution file with `files: []`. A
whole session of "tsc clean" checks proved nothing, and a broken build shipped to the
repo. Use `npm run build` (runs `tsc -b` with `noUnusedLocals`) or
`tsc -p tsconfig.app.json --noEmit`.

**A hidden browser pane freezes animation.** When the in-app browser pane isn't
displayed, `requestAnimationFrame` never fires: framer-motion elements sit at their
`initial` values, exiting elements never unmount, screenshots time out, and screens behind
`AnimatePresence mode="wait"` may never mount. Consequences and workarounds:
- Verify through a dev-only state hook and DOM queries, never screenshots.
- Overflow checks false-positive (a screen parked at `initial={{ x: 24 }}` reads 24px too
  wide). Zero inline transforms before measuring, or confirm the overflow is a transform.
- Reaching framer's module over the Vite dep URL and setting
  `MotionGlobalConfig.skipAnimations = true` lets some `AnimatePresence` trees settle.
- Patching `window.requestAnimationFrame` does not help; framer captures it at load.
- Say plainly in every report that motion is unverified, and ask the user to check it on
  a device. On one project the user confirmed "motion is good" - no agent could have.

**`javascript_tool` shares one scope.** Re-declaring a `const` across calls throws.
Assign to `window.__x` instead.

**Check the deploy, not the commit.** Fetch the live bundle and grep it for the strings
your fix added.

## Layout and interaction

**Invisible overlays eat taps.** A card animated to `opacity: 0` still receives pointer
events. One app's poll result card flew away invisibly and sat over the footer; it was
narrower than the button, so the button's edges worked and its label didn't. Put
`pointer-events-none` on every decorative layer (cards that animate away, confetti,
stamps), and hit-test CTAs with `elementFromPoint`.

**A bordered phone frame shrinks the screen.** `w-[393px] border-[10px]` under
`border-box` gives a 373px screen. Every layout was 20px tight for days. Use
`box-content` on the frame.

**Percentage heights don't resolve inside a flex scroll container.** A celebration overlay
with `absolute inset-0` inside a sheet's scroll body only covered its content height,
leaving a white band. Render takeovers as full-screen layers over the whole device, not
inside sheets.

**`AnimatePresence` needs the keyed motion element as its direct child.** A Fragment
wrapper hides it from presence tracking, so exit animations silently never run.

**Native scrollbars appear on desktop.** Horizontal card rails need a shared utility that
hides the scrollbar on every engine (`scrollbar-width: none`, `::-webkit-scrollbar`), plus
bottom padding so card shadows aren't clipped.

**Small controls fail touch targets.** Chips, segmented controls, back buttons and icon
buttons came in at 30-40px. A `.hit44` class with a centred `::after` sized
`max(100%, 44px)` fixes them without moving a pixel.

## Data and logic

**Hardcoded data drifts the moment the product changes.** In a group-travel app:
- Scripted votes were keyed to three restaurant IDs; when a session had other places the
  votes were dropped, the poll stalled at 5/6 and never closed.
- The poll-close banner announced a fixed winner even when another place won.
- Committing an expense pushed a fixed fixture, so the user's toggles changed the
  preview and not the result.
- The expense used a hardcoded six-person list while balances used the trip's members,
  so skipping a step left someone owing money with no balance row.
- Settled payments flipped a status but never reduced balances, so the final screen
  said "paid" and "−€141" at once.

Derive everything from state. When a derived version exists, delete the fixture so it
can't creep back. Test the off-script paths, not only the demo.

**Non-null assertions crash the whole app.** `RESTAURANTS.find(...)!` inside a sheet that
renders on every frame (open or not) white-screened the app the moment a non-restaurant
appeared. Look up through one unified map and guard.

**An ID is both ends.** One debtor can owe two creditors; `MARK_PAID` keyed on the payer
alone cleared both. Key transfers by `from|to`.

## Files and shells

**A crashed write truncates the file.** A Python script that opened a file for writing,
then crashed on an encoding error, left `store.tsx` at 0 bytes. Write to a temp file and
`os.replace` it; commit before risky sweeps; restore with `git checkout -- <file>`.

**PowerShell round-trips corrupt text.** `Get-Content | Set-Content` mangles UTF-8 and adds
a BOM. Use Python (`io.open(..., encoding="utf-8")`, `newline="\n"`) or the Edit tool.

**Emoji break scripts.** Surrogate escapes like `\uD83D` in a Python string crash on write.
With the no-emoji rule there's no reason for them in scripts at all. Set
`PYTHONIOENCODING=utf-8` on Windows before printing non-ASCII.

**Nested heredocs confuse bash.** A Python heredoc and a `cat <<EOF` in one command broke
parsing. One heredoc per command, or use the Write tool.

## Figma

- Uploaded assets land on the **first** page; move them where they belong.
- `figma.currentPage = ...` throws; use `await figma.setCurrentPageAsync(page)`, once per
  script.
- Switching a variant with `setProperties` resets content overrides; re-apply them.
- Appending to an auto-layout ignores `x`/`y`; wrap related nodes in a row instead.
- A strike line on a rotated node needs `relativeTransform`; eyeballed `x`/`y` misses
  the centre.
- Strokes on a square instance frame show as white squares behind round avatars; put the
  ring on the ellipse.
- Emoji render as tofu boxes in the user's Figma client even when they render in yours.
- Failed `use_figma` scripts are atomic, so a fix-and-retry is safe.

## Deployment and tools

- Netlify without `netlify.toml` serves the raw source: blank page, MIME-type error.
- Netlify rejects an upload containing `.git` (a worktree `.git` file too); deploy a
  clean copy.
- The Netlify MCP connector is sometimes unresponsive; retry once.
- App Store pages are unreliable to scrape; the iTunes Search API returns screenshot URLs.
- Openverse for CC photography; Wikimedia frequently returns 429.
- When agents die with `529 Overloaded`, do mechanical work (sweeps, renames, data
  edits) in the main loop rather than burning retries. When it's a spend-limit error, stop
  and tell the user.
- Plugins can be installed from the CLI when `/plugin` isn't available:
  `claude plugin marketplace add <owner>/<repo>` then
  `claude plugin install <name>@<name>`.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
