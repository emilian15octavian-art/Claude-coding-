# TASKS — single source of truth (git-tracked)

Legend: `[ ]` open · `[~]` in progress · `[!]` blocked (reason given) · `[x]` done (commit hash).
Rules: read this first every session; one task at a time; `bash .claude/tools/integrity-check.sh` must pass before a
box is ticked; commit right after ticking. Plans: `docs/plans/`. Live: `/version.json`. Branch: `ccr-31f08bec-3on9cf`.

## P0 — posting that works every day
- [x] **T04d** Release 95b2288 live 4 Dec (band approved): Palace front door + QoL, Killer Maze video
- [x] **T04c** Release 85a3bfa live 3 Dec (band approved via question box): A-UX1 admin form checks, busy buttons, Clear cache — merge watcher 27/27, live audit 0 problems
- [x] **T04b** Release a625b2d live 3 Dec (band approved via question box): D1/D3/D4, Palace, M-1 — merge watcher 27/27 files OK, live audit 0 problems
- [x] **T04** Deploy branch to main — a93bca0 pushed 2 Dec (band approved via question box; chat/rule approval is refused by the safety classifier, so ask with the question box for each release)
- [x] **T00a** Promoter plans every day (no calm back-off) — 4c6d9ad (live)
- [x] **T00b** Socials Phase A: Meta per-platform rights, one Threads token source, Bluesky preflight, doctor always writes, Metricool read-back — 63b4efd + cfcd5cb
- [x] **T16** Viral score gate (reels 85, carousels 80), Fixer uses only blocks that clear it — 2b59491
- [x] **T21** Drop X (no free cross-posting): dead link removed — 85e8fa4
- [x] **D1** Promoter runs the viral exam + score bar before queuing (regenerate once, else template) — files: `worker/bots.js`, `scripts/checks/worker.mjs` — accept: no Promoter item is queued that fails `examAndFix` — verify: `npm run check:worker` — done: commit "D1: Promoter runs the viral exam before queuing"
- [x] **D3** Courier: stale drop writes per-platform results; one failing account never marks the whole post failed — files: `worker/meta.js`, `scripts/checks/worker.mjs` — accept: regression tests from the live cases (plan §2 causes 2 and 6) — verify: `npm run check:worker` — done: commit "D3: Courier stale records and per-account failure"
- [x] **D4** New posts target every connected account (not only Promoter posts), per-post opt-out; Growth alerts on auth waits — files: `worker/meta.js`, `worker/growth.js`, `worker/fans.js` — accept: a marketing-series video gets TikTok/YouTube rows — verify: `npm run check:worker` — done: commit "D4: targets for all authors, opt-out, Growth alerts on auth waits"
- [x] **D4-fix** (round 3: by:'band' excluded) (90303ac re-review VETO: legacy Studio posts would gain all platforms on deploy -> opt-in only; date-dependent test; crossPlan text skips; genres; admin partial) Omega veto (2 Dec): Studio posts get auto-targets by default + per-post opt-out (fans.js + admin checkbox); D1 genre from release data, AI-call cap, template test; D3 partial = published — agent a392c605 — verify: `npm run check:worker && npm run check:rules`
- [ ] **D2/D6** `post_deliveries` (D1) per account with lease, classified retries, dead letter + desk alert; shadow mode first — files: new `worker/deliveries.js`, `worker/meta.js` — accept: concurrent Post-now vs cron never double-posts — verify: `npm run check:worker && npm run check:rules`
- [ ] **D8/D9** Watchdog at every wake-up + "Account coverage X/Y", per-account pills, "Re-publish to missing accounts" — files: `worker/deliveries.js`, `public/admin/admin.js`, `public/admin/admin.css` — verify: `npm run check:admin && npm run test:supervisor`
- [!] **T05–T08** Band-side: Threads reconnect, Facebook video permission (`publish_video`), Instagram comments permission — blocked: needs the band's Meta login.

- [~] **CF** Content factory — plan `docs/plans/content-factory.md` (band request 4 Dec)
  - [x] **CF-1** (f199d78) Asset brain: `.claude/tools/index-assets.mjs` → `data/soundbank-manifest.json`, `worker/assetbrain.js`; drafts need ≥ 1 real asset — verify: `npm run check:worker`
  - [x] **CF-2** (9388150) Grader + coach (5 pillars, ≥ 85, ≤ 3 coaching passes, weak "new song out now" draft < 50 → ≥ 85) — `worker/grader.js` — verify: `npm run check:worker && npm run check:rules`
  - [x] **CF-3** (6c76954) Global wave scheduler (6 Bucharest slots, DST-correct, pace guard 5.5/day, no duplicates per account) — `worker/waves.js` — verify: `npm run check:worker`
  - [ ] **CF-4** Admin War Room (pace bar, Fill next 24 h, grade cards Before → After) — verify: `npm run check:admin && npm run test:supervisor`
- [~] **TT** 10/10 hive — plan `docs/plans/ten-out-of-ten-hive.md` (band request 4 Dec)
  - [x] **TT-1** (4f1b24d) Scorecard + real-browser audit (`worker/tenten.js`, `scripts/tools/tenten-audit.mjs`), Before → After log — verify: `npm run check:worker`
  - [x] **TT-2** (4f1b24d) Senses See/Hear/Feel from real data only (`worker/senses.js`) — verify: `npm run check:worker`
  - [x] **TT-3** (4f1b24d) Signature logo config + admin compositor + Courier pre-publish gate — verify: `npm run check:worker && npm run check:admin`
  - [x] **TT-4** (4f1b24d) Hunters (public refs → desk/tasks) + `/feed.xml` + organic metadata — verify: `npm run check:worker && npm run check:links`
  - [x] **TT-5** (4f1b24d) Merch forecaster from real signals (`worker/merch.js`) — verify: `npm run check:worker`
  - [ ] **TT-6** Admin "Hive Command" + "War Room" (with CF-4) — verify: `npm run check:admin && npm run test:supervisor`
  - [ ] **TT-7** Daily overhaul scheduled session (fixes top findings on the branch, never deploys alone)
- [~] **HG** Holy Ghost shield — plan `docs/plans/holy-ghost-shield.md` (band request 4 Dec)
  - [x] **HG-1** (c3e5d35) `.claude/shield/scan-threat.mjs` + quarantine + tests — verify: `node .claude/shield/test-shield.mjs`
  - [x] **HG-2** (36d5edb) `.claude/agents/holy-ghost.md` + idempotent `scripts/install-holy-ghost.{sh,ps1}` — verify: installer run twice in a temp HOME
  - [x] **HG-3** (975930d; wired into .claude/settings.json 4 Dec) Hook additions (PostToolUse anti-sabotage, shield on downloads, PostCompact, TeammateIdle; Stop stays cheap) — verify: `node .claude/hooks/test-hooks.mjs`
  - [ ] **HG-4** Admin Holy Ghost panel (with TT-6)
  - [x] **HG-6** Holy Ghost cyber-security niche + admin library (band, 8 Dec: evabenn free-resources list, links only) — 4b14ecd — verify: `npm run check:shield && npm run check:admin`
  - [x] **HG-5** Git-host mesh without CI: drift watch (GitLab/Codeberg/live), signed push webhooks → worker, breakers, D1→KV→memory — `worker/mesh.js` — verify: `npm run check:worker && npm run check:rules` — c5d696f
  - [!] **B2** GitHub Actions mesh — declined: `check:rules` forbids code-host automation (account suspended Nov 2026); equivalent = cron hive + TT-7 sessions
- [~] **DET** Deterministic-first core — plan `docs/plans/deterministic-core.md` (band request 4 Dec)
  - [ ] **DET-1** `scripts/deterministic/` scan/lint/probe/run (zero LLM, JSON, < 1 s), incidents for self-healing — verify: `node scripts/deterministic/test.mjs`
  - [ ] **DET-2** `.agent-core/` portable brain + root `AGENTS.md` + `KNOWLEDGE.json` (sourced facts) — verify: `npm run det:lint`
  - [ ] **DET-3** `scripts/model-router.mjs` free-first failover + JSON-schema validation — verify: router tests (mocked 429/invalid/all-down)
  - [ ] **DET-4** Triple-thinking gate (skeptic verdict file + integrity + det) — verify: flawed change blocked in test
- [x] **QOL-SEO** (b428d04) Site findability + visitor QoL via mkt-seo-audit / ai-seo / schema skills (VideoObject for Killer Maze video, metadata, llms.txt, internal links, CWV) — verify: `npm run check`

- [ ] **GROW-1** 🌱 Bluesky posting failed 3+ days in a row (desk card by growth): root cause + regression test — `worker/meta.js` — verify: `npm run check:worker`
- [ ] **GROW-2** 🌱 domLab (Mr. D.O.M.) quality 50% for 16 shifts (missed founders/Ko-fi answers): fix answers + test — verify: `npm run check:dom && npm run check:worker`
- [ ] **GROW-3** 🌱 doctor "Site check: problems" for 10 shifts and supportDesk for 16 shifts: find the real failing item, fix, test — verify: `npm run check:worker`
- [x] **GROW-6** 🌱 trendScout paused 9-16 Dec: Composio YouTube search answered 403 and the bot crashed into a 7-day pause. Fix: YouTube is one source, not a gate (Bluesky still studied, reason in the summary); regression test in check:worker (fails without the fix) — 15f4595
- [!] **GROW-7** supportDesk "failing" 11-16 Dec is honest: Threads token invalid and X not connected in Composio. Needs DIP: Threads key (admin → Studio → 🔑 Paste a new key, or 🔗 Connect Threads) and X reconnect
- [x] **GROW-8** Promoter marked "failing" on 18 Dec although the day had 3 reels queued by the social session: it now counts posts others queued for the same day (ok, "+N already queued by others"); regression test in check:worker — 54d63f0
- [x] **GROW-9** 21-22 Dec: 0 posts published; the Promoter kept planning Instagram trial reels that only the (broken) direct Meta key can send, so each was held. A broken key now pauses trials for a day like other trial errors, so normal reels go out via Composio; regression test in check:worker — 65873a1
- [ ] **GROW-4** ⚡ Optimiser: /en/gallery/ HTML 127 KB live (budget 120; branch had 89 KB in 837a014) — check regression — verify: `npm run check:html`
- [ ] **GROW-5** 🌱 Promoter still posts Instagram text cards (24–67 views, 0 s watch, per the social session's 9 Dec review) and reels went out 9 Dec 00:02–00:04 UTC with the old bio caption, no 10 Dec site line: drop the text-card slot kind, refresh the caption template, test — `worker/bots.js` — verify: `npm run check:worker`
- [x] **DOM-1** (live d339843) 🌐 Own domain bleedingdebts316.com (DIP bought it 9 Dec, Cloudflare Registrar): canonical/sitemap/captions/QR/IndexNow on the new domain, wrangler custom_domain routes (apex + www), workers.dev stays on (DIP 9 Dec: "don't turn it off"), used by admin tools and probes; public links, captions and search engines on bleedingdebts316.com — attached 9 Dec via the Cloudflare API (apex + www on claude-coding, production); leftover typo entry www.bleedingdebts316.com.bleedingdebts316.com is harmless, remove in dashboard — verify: `npm run check`
- [x] **APP-1** (live d339843) 📱 Installed app opened the browser version (DIP, 9 Dec): home-screen shortcut detection (?source=app in a browser tab → shortcut / Samsung steps in 14 languages), app mode = standalone/fullscreen/minimal-ui/TWA everywhere (install box, fan pass, Palace), manifest launch_handler navigate-existing — verify: `npm run check:play` (new shortcut + standalone tests)
- [~] **VID** 🎬 Video studio overhaul + DaVinci Resolve compatibility (DIP 9 Dec) — plan `docs/plans/video-games-tokens-9dec.md` §1 — plugin pack arrived 10 Dec 15:00 UTC, read and classified (plan §1c, b395005); next: BD316 style kit manifest + PC render script; research + OTIO timeline core can start now
  - [x] **VID-K1** BD316 Style Kit: catalog (5,510 files), 6 looks, `stylekit.mjs` (video/photo/audio + compress + selftest), skill `bd316-stylekit`, tested on band reels — plan `docs/plans/stylekit-10dec.md`
  - [ ] **VID-K2** Hive admin Studio "Look" picker + admin-only kit route (worker), tests, release with DIP's OK
  - [ ] **VID-K3** lyric-reel / reel builders apply the song's look by default; DIP's PC mirror (compress) when his PC is online
  - [x] **VID-1** timeline schema v1 (`docs/plans/timeline-schema.md`) + `worker/timeline.js` validate() with 11 refusal tests in check:worker
  - [x] **VID-2** `/api/fans/admin/timeline`: POST validate+save (422 with reasons), GET ?id= reopen, GET newest-20 list; 6 endpoint tests
- [ ] **GAME** 🎮 Games keep growing: season/holiday engine, new levels bot, full screen everywhere, phone controls — plan §2 — verify: `npm run check:play`
- [ ] **TOK** 🪙 Token economy audit + 1–2 proven compactors — plan §3
  - [x] **TOK-1** DIP 10 Dec: TokenEconomizer + full list hunt + video tools (earshot, Cinematic Skill, VideoLingo, OpenMontage, BLA) — plan `docs/plans/token-and-video-tools-10dec.md` — audit rows, install ccusage + TokenEconomizer (pruning off), register skills (d31f4f5)
  - [ ] **TOK-2** ccusage: audit row, then a read-only cost report before/after TokenEconomizer on DIP's PC — verify: report in `reports/`
- [ ] **SITE** 🗞️ Curator + Herald + Humaniser gate (news, declutter, home announcements, human voice, no AI dashes) — plan §4 — verify: `npm run check:worker`
  - [x] **SITE-1** humaniser gate `worker/humaniser.js` + viral-exam safe fix — verify: `npm run check:worker`
  - [x] **SITE-2** Curator bot (TEAM, desk report, never edits) — verify: `npm run check:worker && npm run check:rules`
  - [x] **SITE-3** Updates panel on home (max 3, fade) replaces BlogPop; blog paged by 3 with cross-fade — verify: `npm run check:interactive && npm run check:i18n`
- [ ] **VID-STYLE** 🎞️ bd316-video-style skill + style lab (grade, cut rate, angles, effects, b-roll from the band's own videos; Resolve Free file doors; 16 GB local AI) — plan §1b
- [ ] **VID-STORY** 📖 Narrated faceless/story videos (8-10 min) with the game sprites (D.I.P., RUSH; villain = shadow creditor) — owner: session_017gMmfEYS8ZwasbREmFsZfm; Higgsfield `faceless-video` workflow priced 9 Dec (10 credits on the account; 9-min ≈ 1,300-1,500 cr full, ≈60-80 hybrid sprite animation, ≈200 stills); crv + VoiceStudio audited; writes into VID's OTIO timeline once committed — ⛔ needs: DIP's reference links, route + credit OK (spend stays within the 10 free credits otherwise), narrator (Arthur/Desmond/Holden)

## P1 — admin hive
- [x] **TR10** Band's list of 10 trending AI repos (Notion, 2 Dec): security-audit each, install the useful ones (skills/CLIs), record the rest — files: `SECURITY_AUDIT.md`, `.claude/skills/` — verify: `npm run check:security && node .claude/hooks/test-hooks.mjs`
- [x] **A-UX1** Admin: client-side form checks (no empty requests), busy states, "🧹 Clear cache & refresh", supervisor settle fix (phone (c) flake) — 58c0188 + 3cf38c1 — `npm run test:supervisor` twice: 14 passed, 0 failed
- [x] **M-1** Visitor bugs from the desk: `/play/` view-transition errors; `/en/gallery/` HTML 149 KB > 120 — done 837a014 (gallery 89 KB in every language) — verify: `npm run check:play && npm run check:html`
- [~] **AS** 🎛️ Admin editing overhaul (DIP 9 Dec: rebuild in place, templates first) — plan `docs/plans/admin-studio-overhaul.md` — owner: session_017gMmfEYS8ZwasbREmFsZfm
  - [x] **AS-0** (12d6f8f) Benchmarks tool + baseline (phone 20,448 px, 175/350 small targets) — verify: `node scripts/tools/admin-shots.mjs`
  - [x] **AS-1** (5cd644e + e6e1983, live 10 Dec) Phone dock, drop zone = picker, ≥ 44 px, no overflow; 5 categories + folding cards + keyword search: phone page opens at 844 px (was 20,448) — verify: `npm run check:admin`
  - [~] **AS-2** (b644b2a, live 10 Dec: tray with IndexedDB cache, thumbnails, duration badges, numbered picks, filter pills, saved pins, Share → AI-Hive, CC0 sound bank; aspect check: each tile shows "9:16 ✓" or "✂ N%" cropped (aspectFit, unit + e2e); next: albums/tags) Gallery manager — verify: `npm run check:admin`
  - [x] **AS-3** (15 templates, all 10/10 on the viral check (viral-core, b644b2a); engine + 11 recipes + build/storyboard/save + 🎬 handoff to the Hook Reel engine with exact beat-locked shot lengths; template → MP4 e2e 9.00 s vs 9 s; split-screen second screen + 16:9 render move to AS-5) 11 music templates → timeline-schema doc → render (node tests + e2e) — verify: `node tests/templates.test.mjs && npm run check:admin`
  - [~] **AS-4** (part 1: Lyric Studio panel in the Hook Reel: waveform + line markers, tap-to-time on the real player, ±50 ms nudge + ripple, .lrc/.srt import + export, off-sheet warning; part 2: Lyric motion picker fade / karaoke / pop / typewriter / bounce, timed to the sheet's sung words, templates hand their motion over; next: burned-in captions from imported .srt) Lyric Studio (waveform, tap-to-time, kinetics, .lrc/.srt) — verify: `npm run check:admin`
  - [ ] **AS-5** Timeline + pro polish (ramps, beat fx, LUTs, ducking, reframe) — verify: `npm run check:admin`
  - [ ] **AS-6** Clipper/Lab merge, A-UX2, SB — verify: `npm run check:admin && npm run test:supervisor`
  - [ ] **AS-7** E2E 375/390/1440, all templates to MP4, before/after benchmarks — verify: `npm run check`
- [ ] **A-UX2** Admin navigation regrouped into Overview / Accounts / Composer / Calendar & Queue / Media / Analytics / System — files: `public/admin/index.html`, `admin.js`, `admin.css` — accept: no overflow/overlap at 1440×900 and 390×844, every section reachable in ≤ 2 taps — verify: `npm run check:admin && npm run test:supervisor` — owner: session_017gMmfEYS8ZwasbREmFsZfm (admin studio overhaul, /admin/studio/, on VID timeline-schema.md)
- [ ] **M0–M7** Metrics bot (replaces Learner), baselines, Engagement Lab (labels only where data exists), hook engine (Triple-Hook, CIA, education), composer "Versions" drawer — files: new `worker/metrics.js`, `worker/elab.js`, `worker/hookengine.js`, `public/admin/elab.js` — verify: `npm run check:worker && npm run check:admin`
- [ ] **A0** Audit rows for already-shipped transformers.js, ffmpeg.wasm, mediabunny — files: `SECURITY_AUDIT.md` — verify: `npm run check:security`
- [ ] **NB** Transcription notebook (A1–A9 in `docs/plans/notebook-and-shorts-phase1.md`) — `/tools/notebook/`, `worker/notebook.js` — verify: per task
- [ ] **SB** Shorts batch studio (B1–B10, same plan) — `public/admin/shorts/`, ReelEngine split of `reel.js` — verify: per task — owner: session_017gMmfEYS8ZwasbREmFsZfm (admin studio overhaul, /admin/studio/, on VID timeline-schema.md)
- [ ] **SOC-B..E** Token vault (AES-GCM), OAuth 1-click for YouTube/TikTok, refresh guard, queue, accounts hub — `docs/plans/socials-phase1.md` — blocked partly: YouTube/TikTok developer apps + secrets from the band.
- [x] **T03** Supervisor suite: 3 open findings handled by A-UX1 — 58c0188 + 3cf38c1

## P2 — public site
- [x] **PAL** Palace hidden-object game `/palace/` — spec `docs/plans/palace-game.md` (locked in git) — worktree commits 0335301..a22d258, branch push left to the lead
  - [x] **PALACE-01** (0335301) Engine + state store: `src/data/palaceWorld.ts`, palace client module (state, zones, save/reset) — verify: `npm run build && npm run check:lint`
  - [x] **PALACE-02** (360966a) Rust Gate intro (skip, sessionStorage) + Warehouse yard hotspots + gate code — verify: `npm run build && npm run check:html`
  - [x] **PALACE-03** (360966a) Killer Maze: node graph, fog, alcoves, ≥2 clues door, hint pulse, keyboard + tap — verify: build + lint
  - [x] **PALACE-04** (360966a) Backstage hub + Control Booth (existing tracks) + Sanctum (cipher, real rewards) — verify: build + lint
  - [x] **PALACE-05** (ae611bc; HUD, deck and i18n in 360966a) HUD + persistent audio deck + home Explore entry + `palace.*` keys in 14 locales — verify: `npm run check:i18n && npm run check:a11y`
  - [x] **PALACE-06** (a22d258) `scripts/checks/palace.mjs` real-browser playthrough 390×844 + 1440×900, wired into `npm run check` — verify: `npm run check:palace`
- [x] **PAL-R** Palace Omega fixes: edited-save zone fallback, locked doors announced, broken/edited-save test
- [x] **PAL-E** Palace front door + QoL (live 95b2288, 4 Dec) — plan `docs/plans/palace-entry-qol.md` (band request 3 Dec)
  - [x] **PAL-E1** Home → Palace on a session's first home visit (never for app/bots/deep links/`?home`), "Enter the website" always visible, remembered choice, continue card — verify: `npm run check:palace && npm run check:dom` — e243389
  - [x] **PAL-Q1** Liminal: Web Audio room tone, flicker/dust/hour light (reduced motion = still), empty-tap lines, return line — f6d88db
  - [x] **PAL-Q2** Satisfying: fly-to-inventory, synth click/chime, vibration, per-zone progress + stamps, saved tick — 11536fa
  - [x] **PAL-Q3** Hint ladder, objective line, settings dialog (sound, tone, fx, vibration, text size, front door), `?` help — 7d49e0c
  - [x] **PAL-Q4** Intriguing: blinking signal for the gate code, daily note (content facts + hooks.json only), relic epilogue — c568bbb
- [x] **VID-KM** Killer Maze official video (juXYo7hpjTM, 1 Dec) on the site — 2d262e5
- [ ] **I18N** Audit English-only visitor text outside daily quotes/Today; translate into 14 locales — verify: `npm run check:i18n && npm run check:spelling`
- [ ] **A11Y** Home page: 14 images without alt text (REFS.md) — verify: `npm run check:a11y`
- [ ] **T12** Lyric timing: Gray Gatz Be after 1:13, insurREXtion ending (band PC: `scripts/tools/lyric-align.py`)
- [ ] **T13** Pixabay search caching (429s)
- [ ] **HC** 🔌 Hive Connectors: our own Metricool in the admin (plan: docs/plans/hive-connectors.md; DIP 10 Dec: "connect all media from the hive, not Composio")
  - [ ] **HC-0** DIP creates the TikTok for Developers app + Google Cloud OAuth client and pastes the keys in admin (only the owner can) — blocked on DIP
  - [ ] **HC-1** worker/oauth.js: start/callback/state+PKCE, encrypted tokens in KV, refresh, revoke — owner: session_017gMmfEepqpnnd4c8LNxGF5 (worker/)
  - [ ] **HC-2** Courier: TikTok inbox upload (+ direct after audit), YouTube resumable upload to DIP8ONE, honest read-back, Metricool off while "account limit" — owner: session_017gMmfEepqpnnd4c8LNxGF5
  - [~] **HC-3** (part 1: card live-reads the health report + Studio results, 7 platforms, Metricool hand-offs never count as posts; Connect/Disconnect switch on when studio.oauth === true) Admin 🔌 Connections hub card (status, connect/reconnect/disconnect, audit state, last result) — owner: session_017gMmfEYS8ZwasbREmFsZfm
  - [x] **HC-4** TikTok + YouTube audit packs (docs/plans/hc-audit-packs.md: app setup steps, review texts, demo script) — owner: session_017gMmfEYS8ZwasbREmFsZfm; DIP submits
  - [ ] **HC-5** e2e mocked OAuth → publish → read-back, then one real post per platform with DIP watching
- [x] **T20** Runtime check runs on Miniflare 5 (v4 converter + explicit module list; 15 features in workerd) — see commit
- [!] **T11** Lab on real phones — blocked: needs a physical phone.
- [!] **BG** Bulgarian public-domain Bible — blocked: no free source found (getbible, eBible checked).
