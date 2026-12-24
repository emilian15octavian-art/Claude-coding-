# Explainer Video (DIP's link, 24 Dec 2026): added after a real test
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

**Tested 24 Dec in the cloud container:** 4 s of three styles at 1080x1920, 24 fps, silent: 26 to 32 s each with all three running at once. 0 known
vulnerabilities, no install scripts run.

| Style | Verdict |
|---|---|
| `satire-punch-explainer` | very good: two cartoon characters, big readable words. Best fit for our jokes (band vs neighbour) |
| `desktop-stickman-studio` | very good drawing and camera; the scene itself is somebody else's story, so only as a reference |
| `kinetic-stomp-drums` | weak in vertical: half of the frame is empty. Our own reels do this better |

**What it is for:** cartoon and stick-figure scenes, which `make-shorts.mjs` cannot draw. It does not replace anything: reels from the band's real footage stay
with `make-shorts.mjs`; the same reel was not made with `hyperframes` or `remotion-*`, so nothing is claimed about those. Not tested: sound, speech, full length.

**Use** (outside the project, never commit its 222 MB):
```bash
git clone https://github.com/doorlessai/explainer-video "$DIR" && git -C "$DIR" checkout 2bb84a4
npm --prefix "$DIR" ci --ignore-scripts
CHROME_PATH=/opt/pw-browsers/chromium node "$DIR/core/render/render-video.mjs" <style or our own html> --aspect 9:16 --fps 24 --out reel.mp4
```
Write our own scene with our own characters (Mr. D.I.P., RUSH's cat faces, Mr. D.O.M.); do not publish its demo scenes.
