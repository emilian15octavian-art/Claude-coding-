---
name: ghost-scroll
description: Build a website whose scroll plays a film - story ledger, key frames, clips made with Higgsfield (Kling 4.5) that join without a cut, frame packs, a page that follows the scroll both ways, an interface drawn for that world, and a check of everything a public site needs (speed, accessibility, cookies, privacy, credits). Use when the user wants a scroll-storytelling site, a cinematic or anime landing page, a "scroll film", a site like an animated ad, or invokes /ghost-scroll. Needs the Higgsfield connector for the pictures and clips. For an ordinary product, app or landing page use ghost; for a scroll story drawn in HTML or 3D use ghost's scroll-stories guide.
license: CC-BY-4.0
metadata:
  author: Federico Vietti
  github: https://github.com/effe-exe
  repository: https://github.com/effe-exe/ghost-studio
---

# Ghost Scroll

*You scroll. The film moves.*

The scroll-film studio of [Ghost Studio](https://github.com/effe-exe/ghost-studio), by Federico
Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0. Keep this credit in copies.

The user is the director. You are the studio: you propose, make, check and report, and the work
ships under their name.

## The idea in one paragraph

Draw the moments where the page rests. Let the video model invent only the way from one to the
next. Every clip starts on key frame *k* and ends on key frame *k + 1*, so the clips join without
a cut, and the page can stop on a drawing you chose. The words live in HTML, over the drawing.

## The run

Five steps. Each ends in a gate: show it, wait for the go.

| Step | You show | Read |
|---|---|---|
| 1 Story | A ledger of 5 to 7 scenes, the look, the cost in credits | below |
| 2 Key frames | One picture per scene, tall and wide, on one sheet | [prompts.md](references/prompts.md) |
| 3 Film | Cheap drafts as contact sheets, then the finals | [prompts.md](references/prompts.md) |
| 4 Page | The page on a real phone first, then wide | [page.md](references/page.md) |
| 5 Launch | The launch check, filled in with what was measured | [launch-check.md](references/launch-check.md) |

If the `ghost` skill is installed too, use its research, originality check and cold evaluator.
They matter more here than on an ordinary page: a spectacular site can still say nothing.

## 1. Story

Ask once, in one round: what is being sold or told, to whom, what they should do at the end, what
is real and what is invented, the look in a phrase, and how many credits may be spent.

Then write the ledger. The page must make sense to somebody who reads only the third column.

| # | The picture at rest | The words | How we get to the next one |
|---|---|---|---|
| 0 | Hero from behind, enemy across the square | Name and promise | Camera flies over the shoulder |
| 1 | A bean cut in two | What is in it | Through the crack of the bean |

- **The move is the show.** Give every passage a door: through an object, into a black shape,
  under a wave, down into a cup. A door hides what the model can't draw and never looks like a cut.
- **One quiet scene.** After three loud ones, one that barely moves. It makes the next one land.
- **The story is the product.** Every scene says one true thing about it. If the fight could sell
  anything else, rewrite it.
- **Last scene: calm, and one action.** The button is there, large, with nothing moving around it.
- **Original only.** No existing characters, series, or a living artist's name in a prompt.

## 2 and 3. Pictures and film

Prices change. Ask the connector for the real cost (`estimate_image_cost`,
`estimate_video_cost`, `balance`) and tell the user the total before the first paid job.

1. Character sheet, enemy sheet, empty place. Approve these first; everything refers to them.
2. Key frames for the tall set. Then the same frames redrawn wide, with the tall one as the
   reference. **Never crop one set into the other**: a phone loses the sides, a desktop the feet.
3. Leave an empty, simple area in each frame where the words go. Same corner in every frame.
4. Draft clips at the lowest resolution. Look at three frames a second on one sheet, not at the
   video only: people will stop on every one of them.
5. Fix the drafts by rewriting the sentence that failed, not the whole prompt.
6. Finals from the approved drafts, so the motion stays the one the user saw.

## 4. The page

[`components/scroll-film.js`](components/scroll-film.js) draws the frames,
[`scripts/pack-film.py`](scripts/pack-film.py) prepares them. Nothing else is needed: no
framework, no scroll library.

Design the interface as part of the world: buttons, menu, progress, loading, even the 404. Then
hold it to the same rules as any other interface: real buttons and links, 44px targets, visible
focus, words that are text.

## Rules that don't move

- Phone first. If a choice is good on desktop and poor on a phone, it is poor.
- Scroll stays native. Nobody's wheel is captured.
- It works without the film: slow network, reduced motion, data saving, no script.
- Nothing flashes more than three times in a second. Impact frames are the anime habit to watch.
- Sound is off until somebody asks for it.
- Say that an invented business is invented, and that pictures are made with AI.
- Never paid jobs without a yes; never "retry" one that may already be running.

---

## BD316 house rules (added by us, 26 Dec 2026; the text above is Federico Vietti's, CC BY 4.0, commit e056ba1)

- DIP's rules win: facts true, song titles never respelled, nothing suggests the music is AI, 14 languages, phone first.
- Ask DIP before spending Higgsfield credits (give the total first), publishing a repo, deploying, or using Figma or another account. Commit trailers stay as our own rules say.
- Extra skills it mentions (unslop, MengTo) are not installed by it: use `unslop-anything` in the site repo, vet anything else first.
- References inform; never copy a design, picture or font from them.
