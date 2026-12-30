---
name: gordian-knot
description: Solves a task that is stuck, using DIP's Alexander the Great method. Use when something failed twice, "can't be done", has no workaround, hits a missing tool, limit, price or blocked route, or before telling DIP no.
---

# Gordian knot

Many people pulled at the knot's threads. Alexander asked what the knot was for, then cut it. When a task is stuck, stop pulling the same thread.

## 1. Name the knot (one line each)
- **Goal:** what DIP needs at the end, not the step that failed.
- **Thread:** the step I keep retrying, with the exact error.
- **Assumption:** the thing I treat as a must that nobody asked for (this app, this order, this format, a graphics card).

Two failed tries at the same step = stop and come here.

## 2. Look from four sides (blind spots)
1. **Tools:** what is already installed and forgotten? `docs/TOOLBELT.md`, `node scripts/skills/library.mjs find <words>`, `node scripts/deterministic/knowledge.mjs search <words>`, DIP's own links first.
2. **Shape:** can the goal be reached in smaller parts, in another order, or without this step?
3. **Time:** was it solved in an earlier chat? Will it still work next month, and for free?
4. **Other eyes:** what would DIP, a fan on a phone, and a sceptic each say is wrong?

## 3. Forge the sword
Write three ways that drop the assumption. At least one is a free open-source tool (`git-hunt`) and at least one needs no new tool. Rank by chance of working against cost (`best-odds`). Test the best with the smallest real trial, about a minute.

No tool fits? Build a small script or skill for it (`skill-authoring`), test it on this task, keep it.

## 4. Cut, then prove it
Do it, then check the **goal** from step 1, not just that the command ran. Record it: `node scripts/deterministic/knowledge.mjs failure ...`, and add a line below if it teaches something new.

## What the sword never cuts
The knot is a technical problem or a wrong assumption. These are walls, not knots: DIP's "ask first" list, a denied permission, a safety check, someone's login or paywall, a site's terms, licences, the truth. Meeting one: do everything that does not need it, then ask DIP one clear question. Never get a refused action done another way.

Still stuck after three real tries? Say so plainly: what was tried, what each showed, and the one thing that would open it.

## Knots already cut
- **Vera's lips without a paid app or graphics card** (30 Dec 2026). Assumption: "needs a GPU". Cut: MuseTalk (free) on the cloud processor, with its fast number format (`torch.autocast('cpu', dtype=torch.bfloat16)`, needs `amx_bf16` in `lscpu`): 371 s down to 105 s for 3 seconds of video, same picture (PSNR 49.8 dB).
- **Voice longer than her clip.** Assumption: "she must be on screen all the time". Cut: show the band's real footage while she names the songs.
