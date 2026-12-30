# v9 scout: Higgsfield-style features, templates, on-phone models, app testing

Checked 30 December 2026. Nothing was installed, cloned, run or committed.

**How verified.** GitHub search API, public GitHub pages and LICENSE files read through a page summariser (not byte-for-byte), and `npm view`.
`gh api repos/...` is blocked for outside repos in this session. `ai.google.dev` and `googlefonts.github.io` do not resolve here (they must be allowed in the session's network settings).
"Unverified" marks anything not read at the source. Re-read a LICENSE file before copying any file out of a repo.

## Bottom line

- **None of the Higgsfield clones surveyed generates on a phone.** They are front ends for paid cloud APIs or for ComfyUI / stable-diffusion.cpp on a GPU PC.
- What can be had on the phone is the Higgsfield *feel*: a named camera-motion and effect bank, made real with a depth map (2.5D parallax) in our WebGL compositor, plus small ONNX models for cut-out and depth.
- The searches found no licence-clean set of ready CapCut-style templates. Write our own as JSON.

## 1. Higgsfield repos

| Repo | Licence (LICENSE file) | What it is | Models | Runs where | Verdict |
|---|---|---|---|---|---|
| [wide-trace/open-higgsfield](https://github.com/wide-trace/open-higgsfield) (13.5k stars) | None (LICENSE URL 404) | Next.js studio: one prompt bar, 38-model picker, per-model settings, media slots by role, batch of 4, gallery with favourites / reuse / 6 s undo, IndexedDB history | Soul, Seedance, Kling, Wan, Flux etc. | Paid cloud API | UI ideas only; copy no code |
| [synvia-corp/Open-Higgsfield](https://github.com/synvia-corp/Open-Higgsfield) | MIT (Synvia Corp) | Python app + web UI, providers, `localgen/` model table, CLI + MCP | Cloud; local Z-Image, SDXL, SD1.5, Wan 2.2, LTX, H3 | Cloud or GPU / Apple PC | PC-worker reference. Model-table schema not read (404) |
| [thehiggsfieldai/OpenHiggsfield](https://github.com/thehiggsfieldai/OpenHiggsfield) | MIT ("Creative Studio contributors") | Story studio: character, script, 6 scenes, cost estimate, MP4 | fal / Higgsfield (models not named) | Cloud | Skip. Borrow the "review scenes and cost before render" step. Its domain resembles the brand name |
| [TechBeme/open-higgsfield](https://github.com/TechBeme/open-higgsfield) | MIT | Capability-driven catalogue: UI built from each model's declared controls and media slots ([docs/providers.md](https://github.com/TechBeme/open-higgsfield/blob/HEAD/docs/providers.md)) | Many providers | Cloud | Reimplement the pattern |
| [higgsfield-ai/skills](https://github.com/higgsfield-ai/skills) | MIT (Higgsfield AI) | 9 official agent skills driving the Higgsfield CLI | Higgsfield, 30+ | Paid cloud | Skip for the app |
| [mojomast/open-higgsfield-skills](https://github.com/mojomast/open-higgsfield-skills) | MIT code; third-party files and weights differ | 38 skills over ComfyUI: camera control, relight, matte, lip sync, upscale, shot QC | LTX-2.5, H3, FLUX | GPU PC | PC-worker candidate after a security check. LTX / H3 weights are restricted |
| [neuregex/freefield](https://github.com/neuregex/freefield) | MIT code; per-model weight licences | 120 ComfyUI apps, one `app.json` manifest + API-format workflow each | Targets 24 GB VRAM; many fit 8-12 GB with variants (estimates) | GPU PC | Best PC-worker template format to adopt |
| [nexu-io/opentv](https://github.com/nexu-io/opentv) | Apache-2.0, **code only** | 200+ templates, node canvas | Cloud, own key | Cloud | **Do not bundle templates**: [TEMPLATE_CREDITS](https://github.com/nexu-io/opentv/blob/HEAD/docs/TEMPLATE_CREDITS.md) says prompts and media belong to their creators |
| [D3voz/openjutsu](https://github.com/D3voz/openjutsu) | MIT; InsightFace non-commercial, YOLO weights AGPL | Character swap in video | H3, SAM 3.1, Qwen3-VL | NVIDIA PC (tested 16 GB VRAM + 64 GB RAM) | Optional PC job later, without the face-fix step |
| [jutsuhq/open-source-higgsfield](https://github.com/jutsuhq/open-source-higgsfield) | CC0 (the list) | About 138 projects with licences | - | - | Discovery index; each project has its own licence |
| [Anil-matcha/Open-Generative-AI](https://github.com/Anil-matcha/Open-Generative-AI) | MIT | [videoEffectCatalog.js](https://github.com/Anil-matcha/Open-Generative-AI/blob/HEAD/packages/studio/src/videoEffectCatalog.js): 161 named effects, 47 of them camera moves; Cinema Studio camera / lens / focal / aperture lists | Muapi (paid); sd.cpp local | Cloud / PC | **Best name list.** Take names and grouping (keep the MIT notice). Do not use its preview media (CloudFront host of unknown owner) |
| [code-with-antonio/open-studio](https://github.com/code-with-antonio/open-studio) | MIT | [lib/presets.ts](https://github.com/code-with-antonio/open-studio/blob/HEAD/lib/presets.ts): 12 presets `{slug,name,image,direction}` | Cloud | Cloud | Good preset schema |

## 2. Adopt / reimplement / skip (ranked)

Effort: S = one module tweak, M = one new module, L = new subsystem.

| # | Item | Action | Licence | Size | On phone | Effort | Source |
|---|---|---|---|---|---|---|---|
| 1 | Camera Motion bank (crash zoom, dolly zoom, orbit, crane, whip, handheld, dutch, snorricam, head tracking, fisheye, focus shift, FPV) | Reimplement as our own transform curves in `fxbank.js` / `timeline.js` (the Motion sheet has 8 today) | names from MIT list | 0 | Yes | M | catalogue above |
| 2 | Depth 2.5D "photo to moving shot" | Adopt MiDaS v2.1 small + our own WebGL displacement shader | MIT | 63.7 MB fp32 (int8 about 17 MB, unverified) | Yes in principle (ORT already bundled) | M-L | [release v2_1 `model-small.onnx`](https://github.com/isl-org/MiDaS/releases/tag/v2_1) |
| 2b | Better depth, optional download | Depth-Anything-V2 **Small only** (Base / Large are CC-BY-NC) | Apache-2.0 | 94.8 MB fp32; quantised builds on HF (unverified) | Likely; speed untested | S after #2 | [vits onnx, third-party export](https://github.com/fabio-sim/Depth-Anything-ONNX/releases/tag/v2.0.0), [licences](https://github.com/DepthAnything/Depth-Anything-V2) |
| 3 | Cut out any object or product (stills) | Adopt u2netp | Apache-2.0 ([U-2-Net](https://github.com/xuebinqin/U-2-Net)) | 4.36 MB (`silueta.onnx` 42 MB for more quality) | Yes | S | [rembg release](https://github.com/danielgatis/rembg/releases/tag/v0.0.0) |
| 4 | Tap-to-select cut-out | MediaPipe InteractiveSegmenter (class is in our tasks-vision 1.4.0); add the model to `build-web.mjs` | Apache-2.0 library; model terms unverified | about 6 MB (unverified) | Yes | S-M | storage.googleapis.com/mediapipe-models (host the build already uses) |
| 5 | Prompt bar + settings generated from a schema; gallery with reuse / favourite / undo | Reimplement | ideas | 0 | Yes | M | TechBeme, wide-trace (ideas only) |
| 6 | PC-worker "Generate" jobs from an app manifest (image-to-video, restyle, relight) | Adopt the manifest format; install ComfyUI apps only after review | MIT code; check every weight | GBs | No (Dip's PC VRAM unknown) | L | freefield, mojomast |
| 7 | Speech noise reduction | RNNoise wasm | MIT | under 1 MB | Yes | S-M | npm [`@sapphi-red/web-noise-suppressor`](https://github.com/sapphi-red/web-noise-suppressor) 0.4.2 |
| 8 | Upscale photo / thumbnail | Real-ESRGAN `realesr-general-x4v3`, exported to ONNX once on a PC | BSD-3 | 4.66 MB `.pth` | Yes for stills (tiled); not video | M | [release v0.2.5.0](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) |
| 8b | Upscale without a model export | `@upscalerjs/esrgan-slim` | MIT | 4.8 MB + TensorFlow.js runtime | Yes | M | npm |
| 9 | Art style transfer (5 styles) | ONNX fast neural style; a gimmick | BSD-3 (folder page) | 6.6 MB each | Stills yes, video slow | S-M | [onnx/models](https://github.com/onnx/models/tree/main/validated/vision/style_transfer/fast_neural_style) (LFS download unverified) |
| 10 | AI voiceover | `kokoro-js` (English voices listed) | Apache-2.0 (npm) | about 80-90 MB q8 (unverified) | Likely | M | npm; weights on HF |
| 11 | Portrait matting | MODNet | Apache-2.0 | unverified | Likely | M | [MODNet](https://github.com/ZHKKKe/MODNet) (needs ONNX export) |
| - | Video diffusion (LTX, Wan, H3), character swap, lip-sync generation | Skip on phone | mixed | GBs | No | - | PC or cloud only |
| - | Face restore (GFPGAN / CodeFormer) | Skip | dependency / non-commercial terms (not re-verified) | 300 MB+ | No | - | - |
| - | AnimeGANv3 | Skip | non-commercial | - | - | - | [repo](https://github.com/TachibanaYoshino/AnimeGANv3) |
| - | RMBG (bria), `@imgly/background-removal` | Skip | restrictive terms (not re-verified) | - | - | - | - |
| - | MediaPipe Face Stylizer | Not available | not found in tasks-vision 1.4.0 `vision.d.ts` | - | - | - | - |

## 3. Templates, transitions, text animation

| Source | Licence | Bundle? | Note |
|---|---|---|---|
| Our own template JSON (beat grid, shot slots, motion, transition, text preset) | ours | Yes | Recommended. Formats (before/after, POV, beat drop, lyric card) are ideas; write original text |
| [gl-transitions](https://github.com/gl-transitions/gl-transitions) | MIT | Already in | npm latest is 3.9.0; we list 3.7.0 |
| [HyperFrames registry](https://github.com/heygen-com/hyperframes) | Apache-2.0 | Yes, with notices | About 450 HTML blocks; port the motion, not the runtime. Check each block's assets and animation-library licence |
| [animejs](https://www.npmjs.com/package/animejs) 5.1.0 | MIT | Optional | Easing / stagger ideas |
| [animate.css](https://github.com/animate-css/animate.css) | **Hippocratic 2.1** in the repo (npm 4.1.1 says MIT) | No | Licence conflict |
| [fluentui-emoji](https://github.com/microsoft/fluentui-emoji) | MIT (repo page) | Yes, subset | Stickers; asset formats not checked |
| `@fontsource/noto-color-emoji` | OFL-1.1 | Yes | 5.8 MB |
| Noto animated emoji | believed CC BY 4.0 | Not yet | Unverified: host did not resolve |
| opentv templates | creators' own | No | See section 1 |
| [DoubleClips](https://github.com/VanVatCorporation/DoubleClips) | GPL-3.0 | No | CapCut-like, copyleft |

## 4. Testing like a user

| Tool | Licence | Role | Verdict |
|---|---|---|---|
| Playwright (already used; Chromium in `/opt/pw-browsers`) with touch + phone viewport | Apache-2.0 | Personas: amateur (random order, double taps, back, rotate, interrupt) and professional (full edit to export) | Adopt; extend `release100.mjs` |
| [fast-check](https://www.npmjs.com/package/fast-check) 5.0.1, model-based | MIT | Random action sequences with invariants (no NaN, undo returns to start, export length); shrinks failures to a short repro | **Adopt (best new addition)** |
| [@axe-core/playwright](https://www.npmjs.com/package/@axe-core/playwright) 4.14.1 | MPL-2.0, dev only | Accessibility on every panel | Adopt |
| [pixelmatch](https://www.npmjs.com/package/pixelmatch) 8.0.0 (or Playwright `toHaveScreenshot`) | ISC | Visual regression of panels and exported frames | Adopt |
| Lighthouse 13.9.1 | Apache-2.0 | Load budget only. For an editor also measure dropped frames, export speed and heap | Partial |
| gremlins.js 2.2.0 | MIT | Monkey test; old (npm 2022); `v7ui` already has one | Skip |
| [android-emulator-runner](https://github.com/ReactiveCircus/android-emulator-runner) | Apache-2.0 | Install the APK on an emulator in a KVM-enabled CI runner | Adopt if CI on this GitHub copy is acceptable (owner rule: GitHub is for research, no deploy). No `/dev/kvm` in this sandbox |
| [Maestro](https://github.com/mobile-dev-inc/Maestro) | Apache-2.0 | Tap flows on that emulator (WebView support unverified) | Second step |

An emulator's GPU, codecs and WebCodecs differ from a real phone, so a real-phone pass by Dip stays necessary.

### QA skills (not installed)

| Skill | Licence | Risk seen | Verdict |
|---|---|---|---|
| Our `.claude/skills/app-release-qa` | ours | none | Keep as the gate; add personas, axe, visual, model-based |
| [anthropics/skills webapp-testing](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) | Apache-2.0 | `with_server.py` runs given shell commands; SKILL.md tells the agent not to read it | Optional; adds little over our harness |
| [testobsessed/exploratory-testing-skills](https://github.com/testobsessed/exploratory-testing-skills) | MIT | installer symlinks into the home skills folder; source not read | **Winner for exploratory charters**; security check, then copy only `skills/` |
| [willcoliveira/qualiow](https://github.com/willcoliveira/qualiow-exploratory-testing-skills) | MIT | hooks can edit settings; fetches packages with npx; mobile setup runs remote installer scripts directly in a shell | Do not install as-is |

Skill bodies were **not** scanned for prompt injection (only summaries were read). That is holy-ghost's job before any install.

## 5. Recommended v9 integration (in order)

1. **Motion bank**: 30+ named camera moves as parameter curves, with preview thumbnails and Director use. No model, no new dependency.
2. **Depth module** (`depth.js`): MiDaS small in ONNX Runtime Web inside a worker; cache one depth map per photo; parallax shader drives dolly zoom, orbit and focus shift. Limit the orbit angle and fill edges to hide stretching. Video clips keep the 2D moves.
3. **"Create" tab**: one prompt bar, preset chips, controls generated from a JSON capability schema, gallery with reuse / favourite / undo. On-phone tools work offline; generative entries appear only when the PC worker reports them. Say plainly in the UI that video generation needs the PC.
4. **Cut-out**: u2netp + tap-to-select.
5. **Own template pack** (30-50 JSON templates) plus "template from a reference video" on the existing shot detector.
6. **PC worker**: ComfyUI bridge with freefield-style manifests. First ask Dip for the PC's GPU and VRAM.
7. **Testing**: fast-check model-based walk, axe, pixel checks, two personas; then the emulator job.
8. Later: noise reduction, upscale, voiceover.

## Open checks before building

- Can the WebView fetch GitHub release assets? They may lack CORS headers. Safest: fetch at build time and bundle, as `build-web.mjs` does for MediaPipe.
- WebGPU in Android WebView: Chrome's [intent to ship](https://groups.google.com/a/chromium.org/g/blink-dev/c/N3RlLGCOTJ4) mentions WebView, but availability on Dip's phone is unverified. Detect `navigator.gpu`, fall back to WASM.
- Measure depth and cut-out time and memory on the real phone. No on-device speed was measured.
- The APK grows by about 70 MB with MiDaS fp32 + u2netp.
- Security check (holy-ghost) on model files (pin SHA-256) and on any skill before it is added.
