# DECISIONS: settled rules and past bugs (check before editing admin/, social/bot or hook files)

Sources: CLAUDE.md, root STATE.md Lessons (archived in `archive/STATE-root-2026-11-27.md`), `.claude/growth-log.md`,
git log to ea6b3ee. Add a line when something is settled or a bug's root cause is found. Do not reopen a settled rule
without the band.

## Settled rules
- Push/merge to GitLab/Codeberg `main` = production deploy: band OK first. Work branch `ccr-31f08bec-3on9cf`; remotes are
  `gitlab`/`codeberg` (no `origin`).
- Any write to live data via admin endpoints (desk, posts, Studio, KV/D1), secrets, paid services, contacting people: ask.
- Stay free: AI on free tiers (`worker/airouter.js` paid providers last; reorder/keys = approval). DeepSeek in the router
  only with `CCR_ALLOW_PAID=1`.
- Socials: official APIs only; no Spotify links; no fake engagement or bots posing as fans; no automatic cold e-mail or AI
  voice calls (drafts only). Trial reels off by default; first comment needs `instagram_manage_comments`.
- Bots: cooldown >= 8 h, <= 40 requests/shift (`check:rules`). `worker/bots.js` `TEAM` is the source of truth.
- Lyrics: only the band's sheets in `content-lyrics/`; read EVERY attachment the band sends.
- UI: Nunito, black/white/#e5383b/#ffd166, phone first, touch >= 44 px, all 14 i18n files, hash CSP (no JS-built inline style),
  reduced motion = gentler, not hidden.
- Done = `npm run check` 22/22 + `npm run hive:sim` + real browser phone/desktop + separate review + rollback note.
- Stop hook stays cheap (lint + ledger gate). Browser/Playwright suites run only via `npm run test:supervisor` or /verify.
- Packages: only what SECURITY_AUDIT.md approves (guard.mjs enforces). claude-flow: pattern reference only, not installed.
- No model identifiers in commits or pushed files; user's e-mail and secrets never in output, commits or third-party requests.

## Past bugs and root causes
- 27 Nov (ea6b3ee) Promoter calm back-off doubled to 48 h, so every other day had no posts (TikTok too) -> plans daily, test in check:worker.
- 27 Nov Dom Lab failed 10 shifts: all questions shared one spam-guard key ('local', no CF-Connecting-IP) -> 429s scored as bad
  answers. askDom waits and retries (351bff6). Internal calls to rate-limited routes must pace or retry.
- 27 Nov Doctor red = x.com/bleedingdebts316 answers 404; Courier red = Facebook (#100) no video permission. Band-side (0adeeb5).
- 26-27 Nov full check failed 3x on things a 30 s single check catches: after content/markup edits run `npm run build` +
  `check:spelling` + `check:html` before the 8-min full run.
- 26 Nov Courier: a partly-posted retry outranked a fresh post and took the wake-up (a747146, regression test).
- 26 Nov cooldown hook fired on "may be rate-limited" next to a 403, and on the proxy's routine 429 note (c3beee0);
  guard matched installs inside heredoc prose. Tests: `.claude/hooks/test-hooks.mjs`.
- 26 Nov guard bypasses (start-of-command rule) found by Omega, closed in 3 rounds (6181407, e0005e0, 0ca2c39).
- 26 Nov Courier fell back to the old Facebook route for unknown/disconnected platforms (8a46bff).
- 26 Nov Promoter leaked hook-pattern notes as captions; Fixer only rewrites bot posts, never moves them (2f960b0).
- 26 Nov `git push origin` failed (no such remote); a subagent prompt went out with an unfilled placeholder (`LANGS`):
  reread templated prompts.
- 26 Nov TS data files: read with plain node (strip `export`), not the unaudited tsx runner.
- 26 Nov Bible verse numbering differs per translation (Russian Synodal = LXX psalms; fr/hu/nl/pl count headings): check text.
- 26 Nov PC hero flicker: blend-mode glow -> two-layer JS crossfade (c552091).
- Don't commit a coding partner's unfinished files to a branch about to be deployed.

- 2 Dec 2026: the viral score is a gate (reels 85, carousels/photos 80); only a band Studio approval skips it. Root cause of low engagement: score was advisory, 9/17 published posts were under 80.
- 2 Dec 2026: guard.mjs misreads redirection tokens after `npm install` / `uv tool install` as package names: run installs without redirection.
- 3 Dec 2026: supervisor suite slowness/flake root cause: settle() counted page 'requestfinished', which Chromium never fires while the page leaves an answer body unread (admin `if (r.ok)` calls) → counter stuck > 0, every settle waited its max, the run outgrew the 10-min command limit, most likely killing the browser mid-test (not reproduced in 8 isolated phone runs) ("Target page, context or browser has been closed", phone (c)). Fix: count in the route handler; admin.js reads every answer (`send()`). Admin buttons go through `onTap()` (busy + no double submit) and validate inputs before calling the server.

## 2026-12-09 DIP standing rule: viral-gated reels go straight to the hive (confirmed in the site session's question box)
Reels another session made that PASS viral-gate (content/tools/viralgate.py) are queued in the hive studio without
asking again (POST /api/fans/admin/studio via workers.dev, curl with a UA; Python's default UA gets Cloudflare 1010).
DIP gets the files + times at the same moment and can veto before the slot. Still asked first: paid AI generation,
anything that fails the gate, deleting posts.

## 2026-12-09 Courier timing: studio items post at the next cron shift, not at their own minute
The Courier runs only at `37 2,8,11,16,18,20 * * *` and posts items whose `when` <= now. An item at 17:38Z waits for
18:37Z; two items between shifts post together. Schedule hand-offs at HH:30Z with HH in {08,11,16,18,20} (one per
slot). Mistake made on 9 Dec: launch reels accepted at :38 times, then re-timed (studio ids in SESSION_LOG).

## 2026-12-09 Peer reel payloads must pass the hive viral exam before queuing
- All 7 launch reels from the social session had opening lines of 16-37 words; worker/viral.js holds anything over 14
  words, without a searchable genre word, or with a viral score under 85 (video). Killer Maze was held at 18:37Z.
- Fix: `node scripts/tools/studio-exam.mjs` (read-only) after queuing; rewrite as hook line (5-10 words, a "why/never/
  number" word), short lines, genre words ("Christian groove metal"), share ask, question on its own line, 3-6 tags.
- Studio KV writes: one write per second on the `studio` key. Space POSTs by 3 s, or a remove can land without its add
  (Day job was lost this way and re-added).

## 2026-12-10 DIP's Four Editors plugin pack: every content path uses the BD316 Style Kit
- DIP: all content creation, editing and scheduling, in every chat and the hive admin page, uses the plugins.
- Rule: before any video/photo/audio goes to the studio or Drive reels, apply a look with the `bd316-stylekit` skill
  (`scripts/tools/stylekit.mjs`); default `red-room`.
- Licence: raw pack files never in git, the public site, the public Clipper, downloads, or third-party AI/upload
  services. Finished media only. Catalog/looks hold names + Drive ids only.
- Lesson: the first LUT pick (Urban Black Grey Dark) greyed the band red; always view a before/after frame.

## 2026-12-23 DIP: never change the spelling of a song title
- "dont change speliing of any title song" (via session_017gMmfEYS8ZwasbREmFsZfm). Song titles stay exactly as the band writes them, e.g. InsurREXion (MANIA). No bot, gate or fixer may "correct" one. RM-03 dropped. RM-41 is roadmap phase 4 (not yet).

## 2026-12-23 DIP: game-dev skills, "use them, all from portfolio for current tasks always"
- 43 game skills installed (`gd-*` from awesome-gamedev-agent-skills, `egd-*` from everything-game-dev-code), text only, shield clean, licences in .claude/library/vendor-licenses/.
- Every other skill from the repos DIP sent is in .claude/library/skills-catalog.md (716 rows, pinned commits) and is read on demand.
- Rule: any task touching public/play/ or the games starts by invoking the matching gd-/egd- skills; any other task checks the catalog via the skill-finder skill before building from scratch.

## 2026-12-25 DIP: "Always" / "take this matter into your own hands"
- Do fixes myself whenever access allows; hand DIP a step only when Google/Meta/etc. require the owner in person.
- Search Console ownership can't be done by API here: Composio's managed GSC app lacks the siteverification scope,
  and the google_site_verification toolkit needs DIP's own OAuth app (no managed auth). DNS TXT needs zone DNS
  write, which the Cloudflare key lacks. So the Verify click stays with DIP; the autopilot (step 0b) reminds and
  takes over everything after it.

## 2026-12-26 DIP: Meta Business Suite pictures (07:00Z + 13:00Z) count toward the 3 posts a day
- On those days the hive has ONE slot, 16:30Z (social chat reels). The Promoter must not plan 20:30Z then; CAP3 guard to enforce.
- 27 Dec: removed F1-debt my4egkv8hwd (payload in c564228 content/reels/hive_items_f.json) and Promoter my4vsvohp4 (exam 54/85), DIP approved via question box.
- 26 Dec 21:45Z: Meta Business Suite also posts an IG reel at 16:00Z most days (18-25 Dec), so DIP alone often fills 3. Hive holds the 6 reels from the scheduling chat (bd316-1206/1208 a-c, site exam 68-80, revised captions requested) and F1-debt until DIP lists his Meta days for 28 Dec-6 Jan (social chat asking him).

## 2026-12-31 DIP: "Postpone posts" (relayed, then confirmed twice in the question box)
- Saved to content/postponed/ and removed from the Studio: my1g8n53lla (1 Jan NY post), myalkb1jp4 (Promoter, 31 Dec 20:30Z). Promoter switched off (promo on:false). my965xb7p4 stays held. To lift: re-add each saved item (studio add) and switch the Promoter back on.
