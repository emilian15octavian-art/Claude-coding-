# Plan: `/palace/` — Bleeding Debts 316 hidden-object / ARG game (locked 2 Dec 2026)

Status: approved by the band ("no more questions"); build in atomic subtasks PALACE-01..06 (TASKS.md).
Inspiration only from public references (REFS.md): never copy names, art, puzzles or UI; never reference
"Arcus Pantheon" or "Sleep Token". All lyrics only from `content-lyrics/` (sheets + `hooks.json`).

## Placement & non-breakage
- New route `/palace/` (Astro page + client module). The home page stays; an entry card in the home Explore drawer
  (all 14 languages) links to it. `/`, `/admin`, `?source=app`, audio/media routes, every `/api` endpoint and every
  existing check keep working. (`/admitere` does not exist in this codebase: nothing to preserve there.)
- Palette: black/charcoal, bone white, band red `#e5383b` (the "crimson"), gold `#ffd166`; Nunito.
- Hash-based CSP: no inline `style=""` strings built in JS; classes + CSS custom properties.
- Phone first, touch targets ≥ 44 px, zero horizontal overflow at 390×844 and 1440×900; reduced motion = gentler
  version (no feature hidden); every hotspot is a real `<button>` with an accessible name; a "text mode" list of
  each scene's hotspots for keyboard/screen-reader players.

## Data & state
- `src/data/palaceWorld.ts`: zones, hotspots (id, zone, label key, position %, reveals clue/item), maze graph (nodes,
  edges, alcoves, start, door), clues (trivia from `src/content/` band facts), puzzles (gate code, cipher), tracks
  (only audio files that already exist on the site), rewards (real existing downloads only).
- State: `localStorage['bd316palace']` = { zone unlocked, found items, clues, solved puzzles, maze visited nodes };
  `sessionStorage['bd316palace-intro']` = intro skipped/seen. Reset button clears both.
- Art override slots: `public/scenes/<zone>/<layer>.webp` replace the procedural SVG/CSS layers when present.

## Stages
- **Stage 0 — Rust Gate (3–4 s max):** shutters open, crimson stamp "BLEEDING DEBTS 316 — ENTER"; rain/industrial
  hum only after a user gesture (autoplay rules); instant `[ SKIP >> ]` + Space/Enter/tap; remembered per session.
- **Stage 1 — Warehouse yard & hidden gate:** sodium lamp, chained gate, graffiti, road cases. Hotspots: rusted padlock,
  broken amp cabinet, chalk 316 sigil, faded tour flyer (true origin facts about Rush The Flow & Mr. D.I.P.). They yield
  a 3-digit gate code derived from real facts → hidden steel door opens.
- **Stage 2 — Killer Maze "Corridors of Doubt":** node graph; tap/click a neighbour, arrows/WASD; fog of war (visited +
  adjacent visible); alcoves with trivia clues, relic fragments and the "Killer Maze" hook audio (existing file only);
  Stage Door needs ≥ 2 clues; hint pulse after 20 s idle or 3 dead ends (no soft-lock on phones).
- **Stage 3 — Backstage "Where Dreams Die or Get Reborn":** red velvet curtains, dead spotlights, mixing console, tube
  amps, lyric notebook (sheet lines only), debt ledger. Secret rooms:
  - *Night-Shift Control Booth* — track player of existing site audio; unlocked by finding the console key.
  - *Grace & Rebirth Sanctum* — unlocked by a lyric/trivia cipher; rewards = existing press kit, existing photos as
    wallpapers, newsletter + Debt Collectors join links. No invented demos.
- **HUD (≤ 10% of viewport):** breadcrumb + map drawer (top-left); hint, motion/FX toggle, reset (top-right);
  inventory + Debt Collectors dossier with free streaming links from `band.json`, no Spotify (bottom-left);
  persistent audio deck across zones (bottom-right).

## i18n
Every UI string in all 14 `src/content/i18n/*.json` under `palace.*` (Serbian Cyrillic, Romanian ș/ț) or in
`_allowed-identical.json` for names. Trivia/clue text in i18n too.

## Verification
`scripts/checks/palace.mjs` (real browser 390×844 + 1440×900): skip intro, solve gate code, reach Stage Door with 2
clues, open both secret rooms, audio deck plays an existing track, no console/page errors, no overflow; wired into
`npm run check`. Plus `check:i18n`, `check:html`, `check:a11y`, `check:dom`, `check:links`, `check:security`,
`check:lint`, `bash .claude/tools/integrity-check.sh`.
