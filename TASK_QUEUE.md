# Task queue

Curated by Claude and the band; committed. Progress logs from hooks go to `.claude/runtime/progress.jsonl` (not here).
**Rule:** take the highest open item whose provider is healthy. Before starting, check `.claude/runtime/cooldowns.json`;
if an item's provider is cooling, skip to the next one that needs a different provider or `local`.
Tags: `[provider: …]` = what it needs (`local` = only this machine; `live` = admin writes, ask first; `pc` = band's PC).
`⛔ needs:` = blocked until that item or answer exists.

## P0 · Security and core
- [x] Security audit of every outside repo in the creator-suite briefs → SECURITY_AUDIT.md `[provider: github-search]`
- [x] Claude harness: guard / cooldown / progress hooks, model fallback, 4 subagents `[provider: local]`
- [x] Flicker fix on the site (deployed 70955f0) `[provider: local]`
- [ ] Deploy the Patreon area (approved, waits for 22/22) `[provider: gitlab]`
- [ ] Verify flicker fix live (version.json + filmstrip test) `[provider: live-site]`
- [x] Deploy timeout found (Cloudflare built the site twice, ~19 min each): wrangler now reuses the checked build `[provider: local]`
- [ ] Faster Cloudflare builds: comic/slide/card images take ~7 s each there (build ~19 min of a ~30 min limit); pre-render or cache them `[provider: local]`

## P0b · Supervisor + AI discovery (brief of 2 Dec 2026)
- [x] Supervisor hardening: anti-sabotage scan of uncommitted + unpushed work, retry cap 6 (reset on pass / new prompt), tests — 075058d (22/22 + hive:sim) `[provider: local]`
- [ ] AI discovery gaps: /feed.xml, /llms-full.txt, /epk.json + /epk, sameAs without Spotify, one EPK source (src/lib/epk.ts), check:jsonld extended `[provider: local]`
- [ ] Admin "AI discovery health" panel: live /llms.txt, /feed.xml, /epk, JSON-LD validity `[provider: local]`
- [ ] Admin "Skill Arsenal" drawer (read-only skills portfolio via the Worker, 1 h cache; "Run Skill Hunt Now" = workflow_dispatch of daily-skill-hunt.yml) `[provider: local]` ⛔ needs: fine-grained GitHub token (Actions: write, one repo) as a Worker secret, from the owner; button stays disabled until then
- [ ] Admin "Mother Brain & API Arsenal" view (shares the Skill Arsenal drawer): BLACKBOARD.json objectives/anti-patterns, API_REGISTRY.json grouped by health status (442 "listed" behind search), key onboarding cards for needs_key APIs `[provider: local]` ⛔ needs: same GitHub token for "Run Skill Honing"/"Scout New Free APIs"; owner OK on how keys are stored (existing 🔑 key box in KV vs `wrangler secret put` command shown — Workers secrets cannot be written from the Worker itself)

- [ ] BD316 story studio (DIP, 9 Dec): 8-10 min narrated faceless videos with the band's game characters (D.I.P., RUSH; villain = a shadow creditor, not Mr. D.O.M.); Higgsfield faceless-video workflow for sheets/voice/SFX/music, animation from the site's pixel sprites (Remotion/HyperFrames, free) or Higgsfield clips; `crv` (claude-real-video, audited) to study the reference channel's pattern and QC clips; hive drafts ideas/scripts only, posting only via Postiz `[provider: higgsfield]` ⛔ needs: DIP's route choice + credits (account has 10; full Higgsfield ≈1,300-1,500, hybrid ≈60-80) + the reference screenshot

## P1 · Bot hive and its routing
- [ ] Studio "share mode" panel for X/Threads (free, intent links) `[provider: local]`
- [ ] Carousels carry the hook music (post as song-backed slide reels) `[provider: local]` then `[provider: live]`
- [ ] Notion → hive: the 12 "Idea" rows feed the Promoter's queue (read-only import) `[provider: composio-notion]` ⛔ needs: band's choice 3 vs 4-6 posts/day
- [ ] PC job queue: the worker exposes admin-only jobs the PC agent pulls (no open ports at home) `[provider: local]`
- [ ] Router on the PC: LiteLLM + Ollama as the last free fallback for airouter.js `[provider: pc]` ⛔ needs: PC specs

## P2 · Audio / video / sound banks
- [ ] Clipper: caption/hook position centre or low (check existing `cappos`), own music upload, music-hook detection, multi-clip from one short video `[provider: local]`
- [ ] Manga: next episodes + Comic Writer bot `[provider: local]`
- [ ] PC studio: whisperX lyric timing, python-audio-separator stems, librosa BPM/key `[provider: pc]` ⛔ needs: PC specs
- [ ] Sound-bank packager: CC0 samples (Freesound API, CC0 filter) → zip + manifest on the site `[provider: freesound]` ⛔ needs: Freesound API key in 🔑 Keys

## P3 · Socials and visuals
- [ ] Postiz on the PC as an extra scheduler behind the editor gate `[provider: pc]` ⛔ needs: PC specs
- [ ] ComfyUI cover art (FLUX.1-schnell), VTracer logos, Lottie "Out now" cards `[provider: pc]` ⛔ needs: GPU
- [ ] "Bryce-style" 3D band artwork from videos/themes `[provider: pc]` ⛔ needs: GPU
- [ ] Radio/playlist/blog outreach: research + drafts only (no automatic sending) `[provider: ai]` ⛔ needs: owner choice — extend the existing 🎯 Opportunities pipeline (KV `opps`, recommended) or build separate D1 `promo_leads`/`promo_drafts` + Promotion tab
- [ ] Drop-links-so-the-hive-learns in admin `[provider: local]`
- [ ] CapCut-style editor in admin (staged) `[provider: local]`
- [ ] Growth brain: trusted-source crawler, open-source radar → DISCOVERED_TOOLS.md, blind-spot advisor, Mem0 memory `[provider: pc]` ⛔ needs: PC specs
- [ ] Viral factory: 3–5 variants per song (interrupt / POV loop / lyric breakdown), staggered split tests `[provider: local]` first, `[provider: pc]` for GPU visuals
- [ ] RE lab (offline container; open formats only) `[provider: pc]` — lowest priority

## Open requests from the band (chat history, 25-26 Nov 2026) — nothing dropped
- [ ] P1 Direct YouTube upload to all 4 connected channels (quota spread) `[provider: composio-youtube]`
- [ ] P1 Viral format library from the 100 Drive docs → docs/viral-formats.json → one format per Promoter slot (formats only, never their videos) `[provider: composio-drive]`
- [ ] P1 Cold-viewer visuals: hook text on frame 1, faces/performance first (reel maker + Clipper) `[provider: local]`
- [ ] P1 Marketing-agency bots: trend scout (what's rising this week), format tester, comment/DM drafts (drafts only), weekly strategy review that rewrites the plan from real metrics `[provider: ai]`
- [ ] P1 SEO for platform algorithms: keyword research for captions/titles (YouTube/TikTok/IG search), audited open-source tools only `[provider: local]`
- [ ] P2 Creative edits from the band's own media: compilations, comic-style animations, memes, funny CC0 sounds, AI reimaginings `[provider: local]` / `[provider: pc]`
- [ ] P2 Carousels with the band's hook music (as song-backed slide reels) `[provider: local]`
- [ ] P2 Clipper: caption/hook position centre or low, upload your own music, music-hook detection, multi-clip a short video `[provider: local]`
- [ ] P2 Manga: next episodes + Comic Writer bot `[provider: local]`
- [ ] P2 Notion Content Ideas (12 "Idea" rows) into the Promoter `[provider: composio-notion]`
- [ ] P3 Reels 22-25 ("Nov 31st" in the picture): wait for fixed versions from the band
- [ ] P3 Bryce-style 3D band artwork (GPU, PC) · Postiz on the PC (needs PC specs) · RE lab (lowest)
- [x] Patreon area + supporters vault (live) · flicker fix (live) · TikTok/YouTube via Metricool (live) · viral exam (live) · strategy v2 (live)
