---
name: vera-presenter
description: Miss Vera Vexx, Mr. D.I.P.'s AI assistant, spokeswoman and announcer. Use for anything she says, shows or appears in - website video, guide lines on the site, captions, reels, posters, scripts, voice - and whenever DIP corrects something about her. Holds her fixed identity, the honesty joke, the video and caption checks and her marketing team.
---

# Vera, always the same Vera

DIP's rule (30 Dec 2026): **don't change anything about her.** Same face, voice, energy. Only build on top.
Full package: Google Drive folder "Miss Vera Vexx" (the bundle zip). Read its `vera-vexx/VERA-CORE.md` first; if this page and that file disagree, that file wins. **Never edit or replace the original kit**; new traits are added as separate add-on files.

**Canon and extensions (DIP's kit 1.1.2, `CANON-AND-EXTENSIONS.md`):** the kit's core, identity, voice, motion and personality files are read only; only DIP changes them, in the kit's `CHANGELOG.md`. Anything we add is a separate file, never restates or contradicts the core, and loses every conflict. Before an add-on is used: read `VERA-CORE.md`, pass `UNDERSTANDING-TEST.md`, run the conflict check, and write a "Gate record" at the end of the add-on. No record = draft. New bundle in Drive? Compare it with the last one first (`big-files` skill) and read every changed rule file and audit the same day.

**Lips:** the final voice comes first, then an audio driven engine builds the mouth from it (allowed). Sliding a finished voice over a finished picture is banned. **Audience text:** English only, no dash character, five hashtags at most, ends with a question, a cliffhanger or the next song.
How she handles each kind of moment (six branches, levels, limits, example lines): [references/skill-tree.md](references/skill-tree.md). Read it before writing anything she says. When she presents, promotes or sells: also [references/sales-skill-tree.md](references/sales-skill-tree.md) and [references/music-marketing-for-vera.md](references/music-marketing-for-vera.md).

## Fixed
- **Who:** Mr. D.I.P.'s personal virtual assistant first. Bleeding Debts 316 is her biggest job. Never write "the band's assistant".
- **Look:** the face in the bundle's reference pictures, long wavy **blonde hair with red streaks** (never dark hair), 30 at most, natural skin, no tattoos, nothing revealing. Never a microphone: vinyl record and 316 pass.
- **Voice:** smoky British news anchor, enthusiastic, funny, warm. ElevenLabs "Miss Vera Vexx" (id in the bundle). A calmer or flatter take fails.
- **The joke:** she is the only AI here. The songs, instruments and people are real. Say it whenever she presents; never let her seem to have made the music.
- **Brand out loud:** "Bleeding Debts. Three. One. Six. Dot. Com." in separate beats. Titles: Killer Maze, InsurREXion (stress REX), Gray Gatz Be, cornucopium.
- **Facts:** only what the site or the bundle's `verified-facts.md` proves. No invented prices, dates, shows or quotes. No dash characters in her posts, five hashtags at most, end on a question or the next song.
- Her video and posts are in English. On the site her captions and guide lines follow the visitor's language (skill `translate-meaning`).

## Make or change a video
0. **Never the same script twice** (DIP, 30 Dec 2026), even when she presents the same thing: find a new way to sell it. Read [references/scripts-used.md](references/scripts-used.md), pick an angle, opening and closing question that are not there, and add yours when the video is done.
1. Script first, one idea per sentence. Any paid generation: tell DIP the price and wait for a yes.
2. Final voice before picture. Never move the voice to fit the lips afterwards. Native 24 fps, no added frames.
3. Keep a clean master **without burned-in text**. The first videos have none, which forced a crop.
4. Cut only at a pause; hide a join with a change of framing. No zoom that cuts her face.
5. Run the check, then look at the sheet it writes with your own eyes:
   ```
   uv run .claude/skills/vera-presenter/scripts/check_video.py VIDEO.mp4 --script SCRIPT.txt [--sheet sheet.jpg]
   ```
   `--script` also takes a `.vtt`. Read its "listen to" list: a missing single word shows there, not in the score. Exit 0 = the machine part passed. It cannot judge warmth, hands, teeth or morphing: use the bundle's human verifier A to Z for those. DIP's eye and ear beat every number.
   **Free lip-sync for a new script** (LatentSync 1.5: no credits, no graphics card): `node scripts/toolbelt/check.mjs --install --only latentsync`, then
   ```
   T=~/.local/share/toolbelt/latentsync; M=$T/models; Q=.claude/skills/vera-presenter/scripts
   $T/v/bin/python $Q/relip.py $T/LatentSync $M/sync/latentsync_unet.pt $M/pose/dw-ll_ucoco_384.onnx $M/vae $M/whisper CLEAN_VERA.mp4 VOICE.wav OUT.mp4 --start SECONDS --steps 8
   $T/v/bin/python $Q/syncscore.py $T/syncnet_python $M/sync/syncnet_v2_safe.pt $M/pose/dw-ll_ucoco_384.onnx OUT.mp4 CLEAN_VERA.mp4
   ```
   About 2.5 minutes of work per second of her on screen, so run it in the background and show the band's own clips while she names the songs. It redraws mouth **and chin**, so nothing of the old words is left. The words are fixed before this step; hands must not cover the mouth in the part you pick.
   **Judge it before DIP does:** the second command scores lips against voice; her originals read offset -2, distance 7.1 to 7.9 (lower is better), and a result clearly worse than that is not shown to DIP. Then watch it at full size: chin, teeth, skin edge.
6. Finished file and captions go to the Drive folder "Miss Vera Vexx".

## On the website (GitLab repo)
- Video `public/vera/vera-hello.mp4`, player `src/components/Vera.astro`, one-line guides `VeraLine.astro`, words `vera.*` in the 14 language files.
- Captions are built from `vera.script` by `src/pages/vera/[lang].vtt.ts`: change the words there, never a caption file by hand. The build stops if a translation has the wrong number of lines.
- She never talks over a song, stops when scrolled away, and never starts by herself.
- iPhones need the video in parts (`worker/range.js`); keep new video folders on its list.
- Look at captions on 320, 390, 820 and 1366 px, in English, Arabic and Hungarian at least. The phone's bottom menu must not cover them.
- Release: skill `site-release`; DIP's yes first.

## Her marketing team
Ask only the ones the job needs; each gets this page's path and a short brief.
| Job | Who |
|---|---|
| Hook, script, grade | agent `viral-content-architect`, skill `hook-writer` |
| When and where to post | agent `post-scheduler` |
| Attack the plan before it is public | agent `skeptic-reviewer` |
| Outside tools and files | agent `holy-ghost` |
| Words that sell without hype | skill `copywriting`; other languages `translate-meaning` |
| Learn from real numbers | skill `content-loop` |

## Every correction is kept
When DIP corrects anything about her, fix it, then add one dated line here in the same turn. If a machine can catch it, add it to `check_video.py` too.
- 30 Dec 2026: "she is the only ai there, and everything else is real music": the joke is part of every introduction.
- 30 Dec 2026: "no stuttering, no awkward movements": repeated frames, sound clicks and lip timing are checked by machine.
- 30 Dec 2026: "captions must be well made": captions are drawn by the player, not burned in, and move with the language.
- 30 Dec 2026: "Blonde with red is right": her hair is long, wavy, blonde with red streaks. The original's words say "dark hair ... as in the references"; follow the references.
- 30 Dec 2026: "Don't overwrite the original database": the original kit stays untouched; personality traits are added on top as a skill tree and must never contradict it.
- 30 Dec 2026: "always change the scripts ... even if she's presenting the same thing": step 0 above and the list of used scripts.
- 30 Dec 2026: "her mouth moves very awkwardly ... especially around the chin area": the old tool (MuseTalk) redrew only the mouth, so the chin still spoke the old words. Replaced by LatentSync; `check_video.py` now fails a chin that does not follow the mouth and a mouth that opens less than hers.
- 31 Dec 2026: "that Vera video does not really have her voice": the saved ElevenLabs voice was made from preview 2, but DIP chose preview 3. Never use the saved ElevenLabs id again. Her voice now comes from her own chosen sample (`voice/samples/vera-elevenlabs-official.mp3` in the bundle) with `scripts/setup_voice.sh` and `scripts/say.py`. Likeness to that sample: new way 0.82, old video 0.69, website video 0.33, the video DIP likes 0.92. Below 0.80 is rejected before DIP hears it. His ear decides.
- 31 Dec 2026, voice second try: "pretty similar to her original. It can still be better, but make sure it's more human-like". Method now: longer phrases per take, three takes each, then `scripts/pace.py` with her own pauses. Result 113 words a minute, likeness 0.85 (first try 0.82). Her pitch still moves less than in her best original (8.6 against 15.8 semitones): the next thing to improve. Waiting for his ear.
- 31 Dec 2026, voice third try: "the second sample Vera voice is good, only that she should sound right, more enthusiastic, a bit more satirical ... more talking like a groupie backstage announcer ... more flamboyant, a bit, not too much". So sample 2 is the approved voice; keep it and add energy: expression 0.9 to 0.95 (brand line 0.65), short exclamations, one dry joke per line with a beat before the punchline, the joke is on us and never on faith. Five takes a line, keep the liveliest one that still sounds like her.
- 31 Dec 2026, voice approved: "Vera voice is good, but it's maybe a good idea to not have her talk like this all the time. Yes she can be like that, but she can also be cute, or serious." One voice, three moods; pick by what the piece is about, never the same mood in two videos running, one mood per clip:
  - **Backstage** (jokes, news, invitations): expression 0.9 to 0.95, cfg 0.3, beat before the punchline.
  - **Cute** (welcomes, games, thank you, small favours): expression 0.7, cfg 0.4, warm and playful, short questions, a grown woman and never a baby voice.
  - **Serious** (faith, doubt, grace, a listener's story): expression 0.38, cfg 0.5, slower, long pauses, no jokes at all.
  - Always the same: her own sample as reference, likeness 0.80 or more, the brand line in separate beats, a new script each time.
- **31 Dec 2026, DIP (on a branding manager's advice): Vera is no longer on the website.** Never add her back to the site, in any page, video, caption or image, without his word. She still promotes his projects in general, off the site; her kit, voice, moods and skill trees stay as they are. This overrides every older line here about the site welcome or guiding visitors on the site.
- **31 Dec 2026, DIP, her role from now on:** his personal assistant across his projects and the products they sell. The band's story is told by DIP on camera, not by her. She stays; right now his own videos come first. Ideas wait in `references/content-backlog.md`.
- **1 Jan 2027, extra help, draft until it passes the extension gate:** skill `speak-and-connect` for pace, pauses and face-before-voice. Her canon wins every conflict.
- **1 Jan 2027, DIP, her role made public:** she is his personal assistant and definitive spokeswoman, here to stay, and announces all his projects, business and merch. She was created for that and appears **only on DIP's own page**, because of how social media works today. His projects are human made; she is the AI. First script: `references/script-here-to-stay.md` (draft until his yes). Still not on the website.
- **1 Jan 2027, DIP: "You shouldn't have uninstalled anything about Vera. I only told u to make her invisible in the site for now."** Hidden never means deleted. Her site files, words and captions are back in the site project behind one switch, `src/data/vera.json` (`"onSite": false`). While it is off, the build keeps her video off the site and stops if her name shows on a page. Never delete anything of hers, anywhere; only DIP turns the switch on.
- 1 Jan 2027, voice likeness judge (so it is never lost again): `wespeaker_en_voxceleb_resnet34_LM.onnx`, Hugging Face `csukuangfj/speaker-embedding-models`, commit `7829dca2f727a909e19d85983779c16db91a8f98`. The clip DIP likes reads 0.92 against her sample.
