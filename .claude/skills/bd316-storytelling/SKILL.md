---
name: bd316-storytelling
description: Reference library for Bleeding Debts 316 story and music videos - the techniques of the 10 greatest music videos (Rolling Stone 2021) and of the 10 great storytelling narrators, mapped to the band's game-sprite characters, plus the free open-source generation stack for DIP's 16 GB GPU. Use when scripting, storyboarding, narrating or styling any BD316 video, reel or faceless story (VID-STORY, VID-STYLE).
---

> Spoken to camera? Also read skill `speak-and-connect` (spark, point, link; pace and pauses).

> **First:** skill `music-marketing` (five lines, post shape, our filter); then `music-marketing/references/writing-books.md`.
# BD316 storytelling reference library (9 Dec 2026)

Learn the **technique**, never copy the footage, shots, choreography, lyrics or voice. No real person's voice is cloned
(narrators below are style references; voices come from Higgsfield presets, VoiceStudio designed voices or the band).
Characters: D.I.P. (cap, white band, shades, long hair, black robe with cross, mic) and RUSH (straw hat with Romanian
ribbon, headphones, red Orthodox Study Bible) from `public/play/sprites.js`; villain = a shadow creditor (debt made flesh).

## 1. Ten music-video references (Rolling Stone, "100 Greatest Music Videos", 2021 top 10)
| # | Video (director) | Technique to learn | BD316 use |
|---|---|---|---|
| 1 | Beyoncé, "Formation" (Melina Matsoukas, 2016) | Dense symbolic tableaux, place-specific imagery, rapid montage of loaded still moments | Romanian village/church tableaux, each frame a symbol (debt ledger, cross, chains) |
| 2 | Johnny Cash, "Hurt" (Mark Romanek, 2002) | Past vs present intercut, decaying set, still performance, total honesty about regret and mortality | **Closest to the band's theme**: archive of mistakes vs the man now; faith after failure |
| 3 | Madonna, "Vogue" (David Fincher, 1990) | Black-and-white glamour lighting, strict geometry, poses as punctuation | B/W + band red accent frames; pose on every downbeat |
| 4 | Childish Gambino, "This Is America" (Hiro Murai, 2018) | Long takes, joyful foreground vs chaos in the background, shock cuts | Calm narrator foreground, the creditor creeping behind |
| 5 | New Order, "The Perfect Kiss" (Jonathan Demme, 1985) | Unadorned live playing in a room, close on hands and faces | Rehearsal-room authenticity cutaways between story chapters |
| 6 | Beastie Boys, "Sabotage" (Spike Jonze, 1994) | Genre parody (70s cop show), character title cards, handheld energy | Character intro cards ("RUSH, the Bible-carrying producer") |
| 7 | D'Angelo, "Untitled (How Does It Feel?)" (Paul Hunter, Dominique Trenier, 2000) | One continuous shot, minimalism, the camera as a gaze | One-take confession scene for the emotional peak |
| 8 | Peter Gabriel, "Sledgehammer" (Stephen R. Johnson, 1986) | Stop-motion/claymation, a visual transformation for each lyric line | Pixel-sprite frame-by-frame gags that literalise the lyric |
| 9 | Guns N' Roses, "November Rain" (Andy Morahan, 1992) | Epic rock-ballad narrative (wedding to funeral), sweeping aerials on the solo | Metal-ballad blueprint: big arc, solo = aerial climax |
| 10 | Michael Jackson, "Billie Jean" (Steve Barron, 1983) | Magic realism (pavement lights up), a pursuer who never catches him | The creditor follows; every step D.I.P. takes lights a verse |
Also most cited for influence: "Thriller" (extended short film), "Take On Me" (rotoscope sketch world meets real life:
the model for sprites meeting live footage).

## 2. Ten storytelling-narration references (style only)
| Narrator | Technique | Use in BD316 narration |
|---|---|---|
| David Attenborough | Hushed present tense, wonder, pause before the reveal | "Here, in a village east of the Carpathians..." |
| Morgan Freeman | Warm, slow, plain words carrying weight | Moral lines: short, unhurried |
| Carl Sagan | Small detail opening to the infinite; poetic metaphor | Zoom from one debt to all of humanity's debts |
| Werner Herzog | First-person philosophy, dark honesty, odd precise detail | The narrator admits his own doubt |
| Peter Coyote | Understated, lets the images speak | Silence over the strongest frames |
| Jacques Cousteau | Explorer's personal "we" | "We followed them into the maze..." |
| James Earl Jones | Low authority, measured pace | The creditor's lines |
| Jeffrey Wright | Modern documentary gravity | Chapter openers |
| Rod Serling (pick, not from a list) | Direct address, setup then twist, cliffhanger close | End of every chapter |
| Orson Welles (pick, not from a list) | Radio-drama immediacy, breaking news urgency | The biggest moment at the end |
Sources for the narrator picks: Voices.com, Inverse, Ranker, IMDb lists (popularity, not objective ranking).

## 3. Story rules (from both lists)
Problem in the first 10 s · each chapter ends on a cliffhanger (Serling) · biggest moment last (Welles/November Rain)
· one symbol per frame (Formation) · past/present intercut for regret (Hurt) · sound-effect cue on every key action
· ~2 s cuts in 10 s blocks (Higgsfield faceless-video rule) · faith answers doubt, never preaches (band creed).

## 4. Free "Higgsfield-like" stack (DIP's PC, 16 GB GPU; audit in SECURITY_AUDIT.md before install)
- Video: **Wan 2.2** (Alibaba, Apache-2.0; small TI2V-5B/1.3B variants fit consumer GPUs), LTX-Video/LTX-2
  (Lightricks; OpenRAIL-style licence with use restrictions; quantised for 16 GB), Mochi 1 (Apache-2.0, 480p, ~24 GB).
  HunyuanVideo 1.5: Tencent community licence; check its territory clause before any use in Romania.
- Orchestration: ComfyUI. Image: FLUX.1 [schnell] (Apache-2.0). Voice: VoiceStudio (approved), Kokoro (check licence).
- Fine-tuning ("train the hive model"): only LoRAs on the band's OWN footage/art/sprites, on DIP's PC.
- "Reverse engineering" = clean-room only: study public outputs, write our own prompts/pipelines; never decompile,
  scrape private weights or copy another product's code or brand (CLAUDE.md).
## 5. The band's own measured style
`research/video-study/BD316-STYLE.md` (4 official videos, 9 Dec): one bold grade per song, yellow italic lyric subs,
lowercase title card, ~2 s verse shots / ~0.5 s hook shots, only 32-45 % of cuts on the beat (raise to ≥ 60 % on hooks).
Sources: rollingstone.com list via Wikipedia/press, thundercompute.com, turingpost.com, aimagicx.com (Dec 2026).
