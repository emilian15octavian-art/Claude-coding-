---
name: viral-gate
description: Mandatory pre-post gate for every Bleeding Debts 316 reel/short. Compares the new post to our own Instagram history (no recycled hooks, captions, CTAs or visual templates), checks feed-ranking signals (full 9:16, hook at 0s, motion in second 1, cuts every 1-2s, brightness, loudness, loop), scores relatability to a stranger and shareability, and blocks anything under 75 or with a hard fail. Use before queueing any post in the hive, and when engagement is flat.
---

# viral-gate

Nothing goes to the hive studio unless `viralgate.py` prints `"pass": true` for it **and** Dip has seen it.

## Why (our data, 30 Nov–9 Dec 2026, 42 reels)
- Average 100 views, 4.5 s average watch, share rate 0.03%: the feed tests us and stops.
- Top reels: full-screen footage, bold colour grade, one big centred line, a take a stranger can argue with.
- Bottom reels: letterboxed 16:9 in black or blurred bars, small text at the top, same "send this to the friend who…" CTA again.
- Same caption reused ~12 times ("Bleeding Debts 316 is an independent metal band…"). Recycled = no new test audience.

## Steps
1. **Refresh history** (Composio workbench, Instagram toolkit):
   `INSTAGRAM_GET_IG_USER_MEDIA` with `ig_user_id=me`, `limit=60`,
   `fields=id,caption,media_type,media_product_type,timestamp,thumbnail_url,media_url,insights.metric(views,reach,saved,shares,likes,comments,ig_reels_avg_watch_time)`.
   Save rows `{id,ts,type,cap,views,reach,shares,saved,likes,ig_reels_avg_watch_time}` to `content/history/ig_hist.json`; thumbnails to `content/history/thumbs/<id>.jpg` (download in the workbench, zip, `upload_local_file`, curl the redirect target).
2. **Write 3+ hook variants** per reel (use `hook-writer`); the hook must be about the *viewer* (you / POV / if you / when you), ≤12 words, with tension or curiosity. Never about "we / our band / our song".
3. **Render full-bleed** with `content/tools/reelgen2.py spec.json` from the music videos (`/home/user/bd316-media/videos`, originals in Dip's Drive). Choose windows that are loud **and** bright **and** moving; no photo slideshows in bars.
4. **Gate**: `python3 -I content/tools/viralgate.py cand.json --history content/history/ig_hist.json --thumbs content/history/thumbs`.
   Fix every `fails` item; fix `fixes` items when cheap. Re-render, re-run.
5. **Optional second opinion (paid)**: Higgsfield `virality_predictor` on the final file. Quote the credit cost to Dip first.
6. **Autopilot (Dip's standing order, 9 Dec):** when the gate passes, upload to Dip's Drive and hand to the hive studio straight away; send Dip the files and times at the same moment (he can veto before the slot). Never queue a FAIL. Hive Courier posts only at cron shifts 02:37, 08:37, 11:37, 16:37, 18:37, 20:37 UTC: set `when` to HH:30Z with HH in {08,11,16,18,20}, one reel per shift. Captions final before hand-off (site is live: last line `Our site is live: bleedingdebts316.com`).
7. **After 48 h**: re-pull insights, add a line per reel to `.claude/memory/SESSIONS.md` (views, avg watch, shares, saves) so the gate's priors improve.

## Scoring (100; pass ≥75 and zero fails)
| Part | Max | Hard fails |
|---|---|---|
| Novelty vs history (hook similarity, recycled 4-word phrases, thumbnail look-alike) | 25 | hook similarity >0.55 |
| Algorithm (1080x1920, no bars, hook at 0s, motion in 1st s, shot ≤3 s, 6–20 s, luma ≥55, −14 LUFS, 3–5 tags, CTA rotation, site line) | 40 | bars, dark, no hook at 0s, no 10 Dec line |
| Relatability (viewer-centred, emotion/situation words, curiosity, ≤12 words) | 25 | – |
| Shareability (question, CTA type, "who/friend/person") | 10 | – |

## Rules
- Rotate CTA type: comment → save → rewatch → send. Never the same type twice in a row.
- No caption phrase that appears in 2+ past captions.
- True facts only; don't claim timings ("drop at 0:07") without checking the audio.
- Label AI content. Real band footage needs no label.

## Hive exam (worker/viral.js) — must also pass before hand-off
The hive holds any reel scoring < 85 on its own exam. Caption rules:
- Line 1: 3–14 words (5–10 best) with a hook word (why / never / a number / POV); no generic opener.
- Short lines (3–8 words); a searchable genre phrase in the body, e.g. "Christian groove metal from Romania".
- Exactly one send/share/tag ask; the question on its own line ending in "?" (no emoji after it).
- 3–6 hashtags.
- Check with `node scripts/tools/studio-exam.mjs` (read-only, site work branch) or ask the site session. Space studio POSTs 3 s apart.

## Stylekit grade (Dip's rule, 10 Dec 2026, relayed by the site session)
After reelgen2 and before the gate, grade with Dip's DaVinci plugin pack (site repo branch ccr-31f08bec-3on9cf): `node scripts/tools/stylekit.mjs need red-room` → download those Drive ids (GOOGLEDRIVE_DOWNLOAD_FILE) into scratchpad/kit/ → `stylekit.mjs apply --look red-room --in <reel> --out <reel> --kit <dir>`. Looks: red-room (default), nolan-grit, vhs-memory, cyber-glitch, church-light, mono-steel. Check one frame. Licence: finished media only; never commit, publish or send the raw LUT/overlay/SFX files to a third-party AI service.
