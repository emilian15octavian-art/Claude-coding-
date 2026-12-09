---
name: clipper-e2e
description: Test Clipper Studio (public/tools/clipper) in a real headless browser, from dropping a video to finished clips. Use after any change to the Clipper's JS, HTML or ffmpeg arguments, before shipping.
---

# Clipper end-to-end test

`npm run check` only proves the ffmpeg arguments, scoring and caption timing are well-formed. It does not render a video. Both timing bugs found so far (clips running to the end of the video, zoom slowing the picture) passed the checks and were caught only here.

1. Make a test video in the scratchpad with known loud parts, so the expected moments are known:
   `ffmpeg -f lavfi -i "testsrc2=s=1280x720:r=30:d=60" -f lavfi -i "sine=f=220:d=60" -af "volume='if(between(t,20,32),1.0,if(between(t,45,52),0.6,0.04))':eval=frame" -c:v libx264 -preset ultrafast -crf 30 -c:a aac -shortest src.mp4`
2. Serve `public/` on a local port in the background (`python3 -m http.server 8765`). Stop it when done.
3. Drive the page with Playwright (`require('playwright')`, launch with `--no-sandbox`). Write the script with the Write tool, not a shell heredoc.
   - The speech model host is not reachable from the cloud container. Set `window.__clipTestWords = [{ text, start, end }, …]` before rendering to exercise captions.
   - Stub `**/api/fans/admin/**` with `page.route` (studio-media, studio, clip-copy) and set `localStorage['bd316-admin']`.
   - Clear `#phase` before each click on `#go`, then wait for it to start with Done, Stopped or Something.
   - Read results from `window.__clipper.clips()` and `window.__clipper.zipAll()`.
4. Verify the files, not just the page text:
   - `ffprobe` each clip: duration equals the chosen length (±0.1 s), 30 fps, the expected width and height.
   - Extract a frame with ffmpeg and look at it: hook on top, caption with the highlighted word, progress bar at the bottom.
   - `unzip -t` the zip.
   - The page reported no `pageerror` and no console errors.
5. Run at least two style combinations in one page session (for example karaoke + centre crop, then box + blurred background). A second run catches buffers that were consumed by the first.

6. After shipping, run it against the live site too: `CLIPPER_URL=https://claude-coding.bleedingdebts316.workers.dev npm run test:clipper`. The local run does not send Cloudflare's headers. The Clipper once passed every local test while failing for every real visitor, because the live site sent two Content-Security-Policy headers (site-wide plus the Clipper's own) and the browser enforced both. The whole test is now the script `scripts/tools/clipper-e2e.mjs` (`npm run test:clipper`); steps 1 to 5 describe what it does.

Say plainly what was not tested: real speech recognition, the AI post text and real scheduling only run on the live site.
