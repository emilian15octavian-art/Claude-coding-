---
name: hive-growth
description: The Bleeding Debts 316 growth playbook learned from real results - what to post, how to open, the viral exam, posting routes (Composio, Metricool, Drive reels, YouTube channels), Drive folder rules and the open-work list. Use before changing the Promoter, the Courier, captions, formats or posting routes, before queuing posts, and whenever the user says engagement is low, asks for a strategy change or asks "what did we learn".
---

# Hive growth playbook

Read `CLAUDE.md` first. This file holds what the band's own numbers taught us; update it when new results arrive.

## What the data says (Instagram, 60 posts, 16-25 Nov 2026)
- Average 83 views (median 72), reach 64, **0 shares on every post**, 0.2 comments per post.
- Real footage of the band (Mr. D.I.P. vocal reels, band intro, "I paid to record it…") gets 150-210 views.
- Generated text cards and photo carousels get 11-21 views. Days with 14 posts split the small audience.
- Repeated openers hurt ("Bleeding Debts 316 is an independent metal band…" opened 5 posts).
- Re-check with `INSTAGRAM_GET_IG_USER_MEDIA` (fields incl. `insights.metric(reach,saved,shares,views)`) through
  Composio before changing strategy; never guess numbers.

## Rules now in the code (worker/bots.js, worker/viral.js, worker/meta.js)
- Volume: 4-6 posts a day (band decision, kept against the data's suggestion of 2-3).
- Openers: educational / triggering formulas first in `HOOK_FORMULAS` ("X didn't happen. The real reason: Y",
  "Nobody tells you…", "Unpopular opinion…", expectation vs reality, lesson learned). Honest facts only.
- Every post gets one share ask before the hashtags (`withShareAsk`); no opening line repeats within 30 days.
- A reel every evening; the Promoter makes carousels or reels only (`PROMO_KINDS`).
- **Viral exam** (`worker/viral.js`, run by the Courier before publishing): visual (reel/carousel), audio (video with
  sound), text hook (3-14 words, no generic opener), description (searchable genre words), captions (share ask,
  3-6 hashtags). Must pass text + captions and 4 of 5, else the post is held with reasons. Band approval overrides.
- Spotify: the songs are on every store via RouteNote except Spotify, on purpose. Posts may say the band disagrees
  with how Spotify treats small independent artists; never a Spotify link, pre-save or "listen on Spotify".
- Facts: "brothers in faith" / "orthobros" (not blood brothers); "unreleased" means the new versions coming.

## Posting routes
- Instagram, Facebook: Composio Connect (`worker/composio.js`). Facebook rate-limits after heavy days: it retries.
- TikTok, YouTube (DIP8ONE), Threads: Metricool hub, brand 8106502 (`metricool_mcp` must stay in `CONNECT_TOOLKITS`).
- Bluesky: direct. X: share buttons only (paid API refused).
- YouTube channels 2-4: connected in Composio (aliases second-channel, third-channel, fourth-channel); direct upload to
  them is NOT built yet (open work below). Google limits uploads per project per day.
- Never connect a second Metricool account (their terms ban multiple accounts; risks the main brand).
- An unknown platform must never fall back to another route (`meta.js`: it used to fall back to Facebook).

## Google Drive "BD 316" (band's folder)
- `FAN ACCOUNTS/` and `FAN ACCOUNTS/Killer Maze/`: the band's own reels (reel 1-32, chapter/verse cuts). OK to post.
  Courier fetches a fresh 1-hour link at posting time (`media.drive` = file id); nothing is made public.
- Reels 22-25 show "Nov 31st" burned into the picture: held until the band sends fixed versions.
- `#1`…`#100` folders (viral formats): **use the documents' formats only; never post their videos** (they do not
  portray the band). Their songs are third-party: when a format needs a trending sound, note that the band picks it in
  the app by hand.
- Captions: `worker/captionbank.js` (from the band's Top 30, adapted to the facts above; all pass the exam on reels).
- Lossless masters: the 4 songs as FLAC in the folder root.

## Open work (keep TASK_QUEUE.md in sync)
1. Direct YouTube upload to all connected channels (spread across channels within Google's quota).
2. Visuals for cold viewers: big hook text from frame 1, faces/performance first, no slow intros (reel maker).
3. Viral format library from the 100 docs: distil to `docs/viral-formats.json` (hook template, beats, why it works,
   band version) and feed the Promoter one format per slot. Copy results to the repo at once (the Composio sandbox
   can be wiped).
4. Creative edits from the band's own photos, music and videos: compilations, comic-style animations, memes, funny
   CC0 sounds, AI reimaginings (audit every new tool in SECURITY_AUDIT.md first).
5. Postiz on the band's PC (`services/pc-studio/`), then wire its API behind the editor and the exam.
6. Faster Cloudflare builds (comic images ~7 s each there).

## Before any deploy
`npm run check` 22/22 + `npm run hive:sim`, then ask. Cloudflare's gate runs at any hour: tests must not depend on
the time of day (test with a shifted clock: `SHIFT_H=<hours> NODE_OPTIONS=--import <shim>` as on 26 Nov 2026).
Watch the build with the Cloudflare API (token saved on the environment) and read logs on failure.

## Lyric hook reels (band decisions, 26 Nov 2026)
- Only the songs' **hooks** go on reels, to build an earworm (short loops replay automatically). Hook windows, band lyric
  lines and word timings: `content-lyrics/hooks.json` (from the band's own sheets in `content-lyrics/*.txt`; these
  are the only correct lyrics; never transcriptions, captions or old Drive notes).
- Lyrics simply **appear on screen** line by line as they are sung: no karaoke fill (only with `--karaoke`).
- Look = the **official videos**: lemon-yellow (#E9F23A) sentence-case lines, low and centred, in the site font
  (Nunito 900); each song graded like its video (`public/tools/clipper/looks.js`: Killer Maze cold blue, Cornucopium
  dark green, Gray Gatz Be warm contrast, insurREXtion teal/psychedelic). Prefer the band's own official footage
  (already graded: use `--look none`), then free-use stock that fits dystopian / apocalyptic / abstract.
- Tool: `node scripts/tools/lyric-reel.mjs --video … --audio master.flac --at <hook.at> --dur <hook.dur>
  --lyrics lines.txt --look <song> --out reel.mp4`. Manual version: admin 🎬 Hook Reel studio (in progress).
