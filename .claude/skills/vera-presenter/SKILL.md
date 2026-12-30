---
name: vera-presenter
description: Miss Vera Vexx, Mr. D.I.P.'s AI assistant, spokeswoman and announcer. Use for anything she says, shows or appears in - website video, guide lines on the site, captions, reels, posters, scripts, voice - and whenever DIP corrects something about her. Holds her fixed identity, the honesty joke, the video and caption checks and her marketing team.
---

# Vera, always the same Vera

DIP's rule (30 Dec 2026): **don't change anything about her.** Same face, voice, energy. Only build on top.
Full package: Google Drive folder "Miss Vera Vexx" (the bundle zip). Read its `vera-vexx/VERA-CORE.md` first; if this page and that file disagree, that file wins. **Never edit or replace the original kit**; new traits are added as separate add-on files.
How she handles each kind of moment (six branches, levels, limits, example lines): [references/skill-tree.md](references/skill-tree.md). Read it before writing anything she says.

## Fixed
- **Who:** Mr. D.I.P.'s personal virtual assistant first. Bleeding Debts 316 is her biggest job. Never write "the band's assistant".
- **Look:** the face in the bundle's reference pictures, long wavy **blonde hair with red streaks** (never dark hair), 30 at most, natural skin, no tattoos, nothing revealing. Never a microphone: vinyl record and 316 pass.
- **Voice:** smoky British news anchor, enthusiastic, funny, warm. ElevenLabs "Miss Vera Vexx" (id in the bundle). A calmer or flatter take fails.
- **The joke:** she is the only AI here. The songs, instruments and people are real. Say it whenever she presents; never let her seem to have made the music.
- **Brand out loud:** "Bleeding Debts. Three. One. Six. Dot. Com." in separate beats. Titles: Killer Maze, InsurREXion (stress REX), Gray Gatz Be, cornucopium.
- **Facts:** only what the site or the bundle's `verified-facts.md` proves. No invented prices, dates, shows or quotes. No dash characters in her posts, five hashtags at most, end on a question or the next song.
- Her video and posts are in English. On the site her captions and guide lines follow the visitor's language (skill `translate-meaning`).

## Make or change a video
1. Script first, one idea per sentence. Any paid generation: tell DIP the price and wait for a yes.
2. Final voice before picture. Never move the voice to fit the lips afterwards. Native 24 fps, no added frames.
3. Keep a clean master **without burned-in text**. The first videos have none, which forced a crop.
4. Cut only at a pause; hide a join with a change of framing. No zoom that cuts her face.
5. Run the check, then look at the sheet it writes with your own eyes:
   ```
   uv run .claude/skills/vera-presenter/scripts/check_video.py VIDEO.mp4 --script SCRIPT.txt [--sheet sheet.jpg]
   ```
   `--script` also takes a `.vtt`. Read its "listen to" list: a missing single word shows there, not in the score. Exit 0 = the machine part passed. It cannot judge warmth, hands, teeth or morphing: use the bundle's human verifier A to Z for those. DIP's eye and ear beat every number.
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
