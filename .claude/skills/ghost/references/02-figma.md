# Phase 2 - Figma

Load the `figma:figma-use` skill before the first `use_figma` call, and
`figma:figma-create-new-file` before creating the file. If the user belongs to more than
one Figma plan, ask which one.

## File structure

| Page | Contents |
|---|---|
| Cover | Title, one-line concept, chips for each section, device and font, **the live prototype URL as a clickable link** (add it once deployed - assessors open Figma first) |
| 01 Exploration | Competitor flows grouped by app, each group with its COPY / IMPROVE / DIVERGE verdict; the user's mood-board picks; a credit line under every reference (from `CREDITS.md`) |
| 02 Design System | Foundations → Atoms → Molecules → Organisms |
| 03 Wireflow | ≤10 frames at native device size, connectors with step labels, an annotation card under each |
| 04 Hi-Fi | The chosen screens at full fidelity |

## Design system first

1. **Variables** for every colour token, with explicit scopes (never `ALL_SCOPES`).
2. **Text styles** for the whole type ramp and **effect styles** for elevation.
3. **Components as variant sets** with every state (Default, Pressed, Disabled, Selected,
   plus Hover for web), each with a description.
4. Lay the page out in labelled atomic sections. Molecules use atom instances inside.

## Exploration

Upload screenshots with `upload_assets` (multipart, filename becomes the layer name).
**Uploads land on the first page**, not the one you are working on - find them there and
move them into Exploration rows. Resize to the phone aspect and round the corners.

## Wireflow

- ≤10 frames. If the built product has grown, merge frames rather than exceed ten
  (a group-travel app merged poll-closed into live voting, and the settle board into balances, to make
  room for the AI planner and Memories).
- Real content from the UX spec, every frame.
- Draw state changes, don't assert them: if the scenario says "the app notifies everyone",
  show the banner and the feed, not an annotation saying so.
- Parallel builder agents each own a disjoint x-range and never touch other nodes.
- Each frame gets a status bar and a tab bar **instance**, and an annotation card below.

## Hi-fi

- Real photography. Openverse (`api.openverse.org/v1/images/?q=...`) returns CC images
  without rate-limit trouble; Wikimedia often returns 429. Upload, take the `imageHash`
  from the created frame, apply it as an image fill, then delete the temp frame.
- Bind text to the text styles from the first node (wireframes often use auto line height
  and can't be bound later without reflow; hi-fi must be).
- For component states and details, pull `find-refs.mjs designs --section "UI Elements"
  --category <component>` and take ideas, not pixels.
- Build from instances only. Promote any repeat to a component as you go.
- Icons via `figma.createNodeFromSvg` with lucide paths, never emoji glyphs.

## Compliance sweep (automatic after every batch)

Send the art director agent through every new frame: one-off copies of components,
avatars or buttons that should be instances, unbound text, off-token colours, margin
drift, and repeated patterns that need promoting. It fixes and reports.

**Gate:** walk the user through the file. They will spot things in their Figma client
that render differently in yours (emoji tofu, clipped badges) - fix each at the
component, not the instance.

## Keeping Figma true to the build (Phase 4)

Once the app ships, the brief's "does the prototype match the design" question cuts both
ways. Sync Figma to the code: on one project the real avatar SVGs were rendered server-side
from the app's own `node_modules`, checked byte for byte against the live site, and imported
with `createNodeFromSvg`.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
