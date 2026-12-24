# Explainer Video (DIP's link, 24 Dec 2026): read, NOT yet installed or run
https://github.com/doorlessai/explainer-video · MIT · commit 2bb84a4 · about 6,000 stars, created 6 Dec 2026.

132 ready-made animation styles (stick figures, maps, paper cut-outs, big moving type) drawn in code with Three.js and Canvas,
rendered to MP4 with Chromium and ffmpeg, 16:9 or 9:16, without paid AI video.

**What we found by reading:** shield scan clean (one 5 MB+ video skipped); two dependencies (playwright-core, three); its server listens on
this computer only; the paid voice service runs only with a key and an explicit `--allow-network`. Not every file was read.

**Rules if we use it**
- Its instructions tell the assistant to advertise two paid services (Renoise, OpenSpeaker) with referral links. We do not do that.
- Its styles are modelled on named YouTube channels. Use the craft (pace, layout, camera), never a copy of a channel's look, characters or name.
- Our own footage, art, lyrics and colours. Every fact true. No synthetic voice as if it were the band.
- Default speech goes to an online service (edge-tts): do not send private text to it.

**Still to do before it counts as added:** install from its lock file without install scripts, render a short 9:16 test, and compare it with
`hyperframes`, `remotion-*` and `scripts/tools/make-shorts.mjs` on the same reel ("better one wins").
