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
- [ ] Radio/playlist/blog outreach: research + drafts only (no automatic sending) `[provider: ai]`
- [ ] Drop-links-so-the-hive-learns in admin `[provider: local]`
- [ ] CapCut-style editor in admin (staged) `[provider: local]`
- [ ] Growth brain: trusted-source crawler, open-source radar → DISCOVERED_TOOLS.md, blind-spot advisor, Mem0 memory `[provider: pc]` ⛔ needs: PC specs
- [ ] Viral factory: 3–5 variants per song (interrupt / POV loop / lyric breakdown), staggered split tests `[provider: local]` first, `[provider: pc]` for GPU visuals
- [ ] RE lab (offline container; open formats only) `[provider: pc]` — lowest priority
