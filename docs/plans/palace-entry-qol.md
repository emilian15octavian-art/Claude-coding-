# Plan: Palace as the site's front door + quality-of-life pass (locked 3 Dec 2026)

Band request (3 Dec): "The hidden object game should begin when opening the site and be able to switch to home page
if the person does not wish to play. Also add any quality of life to the palace so it feels both liminal and
satisfying to play as well as intriguing." Builds on `docs/plans/palace-game.md` (all its rules still apply).

## E — Front door (open the site → the Palace)
- **When:** a person opens a home page (`/` or `/<lang>/`) as the first page of a browser session (direct visit,
  bookmark, or a link from another site). The home page sends them to `/palace/` (or `/palace/<lang>/`) with
  `location.replace` before the hero paints (small early inline script; CSP hash added by postbuild).
- **Never when:** `?source=app` or app mode; any page other than a home page (deep links, songs, blog, shows…);
  navigation inside the site (same-origin referrer or a session flag already set); search engines and test
  robots (`navigator.webdriver`, bot user agents) — so crawlers still index every home page and the root page
  rule "never redirects for search engines" holds; no JavaScript (people see the home page as today);
  `?home` in the URL; the visitor chose "straight to the website".
- **Way out, always visible:** a clear "Enter the website →" button on the intro and in the HUD at all times
  (≥ 44 px, keyboard reachable, first in tab order on the intro), plus Esc on the intro. It goes to the matching
  home page with `?home`, and sets the session flag so the visitor is never sent back during that session.
- **Remember the choice:** tick box "Next time, take me straight to the website" (`localStorage['bd316entry']`
  = `site` | `palace`). Reset progress does not clear it; the Palace settings dialog can change it.
- **Return visitors who play:** "Continue where you left off" (zone, % found) on the intro.

## Q — Quality of life (liminal, satisfying, intriguing)
Liminal
- Room tone per zone made with Web Audio (no new files): sodium-lamp buzz, distant rain, maze air, backstage hum;
  starts only after a tap, own volume slider, mute remembered.
- Slow light flicker, drifting dust, vignette; the lamp colour follows the visitor's local hour (dusk/night/dawn).
  Reduced motion = still light and dust (gentler, nothing removed).
- Empty-space taps answer quietly ("Only dust here." variants), so nothing feels broken; return visits get a
  line that notices you came back ("The gate remembers you.").
Satisfying
- A found item lifts and flies into the inventory; soft synthesized click/chime; light vibration on phones
  (`navigator.vibrate`, off with the effects toggle).
- Per-zone progress ("3/5 found") on the map and HUD; a stamp when a zone is complete; small "saved" tick.
- Hint ladder: nudge (text) → glow on the area → reveal, never a dead end; an "Objective" line saying what to
  do next.
- Settings dialog: sound, room tone, effects, vibration, text size, front-door choice; keyboard help (`?`).
Intriguing
- A "signal" in the yard: a flickering light that blinks the gate code's digits for those who watch (another
  path to the code, still solvable from the clues).
- A daily changing note in the maze built only from facts in `src/content/` and lines in
  `content-lyrics/hooks.json` (never invented lyrics).
- A third secret: finding every relic opens a short epilogue card with the band's real links (no Spotify) and the
  newsletter.

## Tasks (TASKS.md)
- PAL-E1 front door: home redirect rules + way out + remembered choice + continue card — verify: new cases in
  `scripts/checks/palace.mjs` (redirect for a first visit with webdriver hidden; no redirect for `?source=app`,
  deep links, `?home`, same-session, bots, "straight to site" choice), `npm run check:dom`, `check:links`.
- PAL-Q1 liminal layer (room tone, light, dust, hour colour, empty taps, return line).
- PAL-Q2 satisfying layer (fly-to-inventory, sounds, vibration, progress, stamps, saved tick).
- PAL-Q3 hint ladder + objective line + settings dialog + keyboard help.
- PAL-Q4 intriguing layer (signal, daily note, relic epilogue).
- Every string in all 14 i18n files; `npm run check` 23/23 + `hive:sim`; review; then the band's deploy box.

## Non-breakage
Existing checks open home pages under Playwright (`navigator.webdriver` = true), so they keep seeing the home page;
the palace check covers the front door explicitly. Home LCP is untouched for robots and returning visitors who
chose the site. `/admin`, `/api`, audio/media routes and `?source=app` unchanged.
