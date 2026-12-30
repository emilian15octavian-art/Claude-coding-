# The reference library

Ghost Studio's reference library is [ui-catalogue](https://github.com/effe-exe/ui-catalogue): 5,627 credited designs
(sites, UI elements, motion, graphics, ads, app shots) and 192 real apps with 66,846
captioned screens. Every phase pulls references from it instead of from memory or
whatever a web search turns up. Field definitions are in
[data/README.md](https://github.com/effe-exe/ui-catalogue/blob/main/data/README.md), and raw `jq` recipes in
[AGENTS.md](https://github.com/effe-exe/ui-catalogue/blob/main/AGENTS.md).

## The finder

```bash
F=<skill>/scripts/find-refs.mjs   # <skill> = this skill's folder

node $F designs <words> [--tag "Dark mode"] [--section Sites] [--category Buttons] [--type image|video]
node $F screens <words> [--app Revolut]       # search captions across every app flow
node $F apps    <words> [--platform mobile]   # which apps cover a flow (name, screen topics)
# add --limit N and --copy studio/references/<group> to save the files with a CREDITS.md
```

Every word must match. Tags are exact and case-sensitive in the data (`Saas`, not `SaaS`);
`jq -r 'to_entries[:60][] | .key' data/tags.json` lists the common ones. The finder looks
for the catalogue in `--catalogue`, then `$UI_CATALOGUE`, then the repo it sits in. With
none of those it streams the indexes from GitHub (a few seconds per search), so it works
in any project; clone the catalogue for heavy use. Missing media is always downloaded. For videos it saves the poster frame; open
`media.file` only when the motion itself matters.

## What to pull, phase by phase

| Phase | Pull | Why |
|---|---|---|
| 1 Research | `apps` + `screens --app` for each competitor that is in the catalogue: the whole flow for the scenario's core jobs (onboarding, checkout, the signature mechanic) | Full real flows beat six App Store marketing shots; COPY / IMPROVE / DIVERGE verdicts can point at a specific screen |
| 1 Research | `screens <job>` across all apps (e.g. `split bill`, `empty state`, `paywall`) | How the whole market solves one job, not just the named competitors |
| 1 Direction | `designs` filtered by the World and Character words, plus the industry tag and theme | A 12-20 image mood board the user can react to before any hex value is set |
| 2 Figma | The saved folders from Phase 1 | Exploration page rows, each with its credit line |
| 2 Hi-fi | `designs --section "UI Elements" --category <component>` for each core component | State and detail ideas for the atoms and molecules |
| 4 Motion | `designs --section Motion` and `--tag "Micro interaction"` / `"Hover effect"` / `"Scroll animation"` | Concrete references for the motion designer; reject anything that loops or flashes |
| 4 unslop | Two or three references the user picked in Phase 1 | Something to compare the coded screens against, so the audit is not by taste alone |

## Rules

- **Read before you look.** Filter by text, then open only the posters you need. Never
  load `designs.jsonl` or `screens.jsonl` whole.
- **References inform, they are not copied.** Take patterns, hierarchy and mechanics; the
  palette, type and signature come from the user's direction. Nothing traced, nothing lifted.
- **Credit everything.** Keep the `CREDITS.md` the finder writes next to the images, and put
  the creator and link under every reference on the Figma Exploration page. App screens
  belong to the company that makes the app.
- **The user curates.** Show candidates as a grid in the gate and let them pick; the picks
  go into `studio/02-design-direction.md` as the visual benchmark.
- An app missing from the catalogue falls back to `fetch-screenshots.mjs` (App Store API).

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
