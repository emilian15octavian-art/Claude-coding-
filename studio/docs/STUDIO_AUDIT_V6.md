# BD316 Studio: A-to-Z audit and the "beat the market" quiz (v6, 23 Dec 2026)

## 1. How the audit was done

`test/audit.mjs` drives the real app in Chromium. It runs at two screen sizes: the folded Fold 4 (360×780) and a PC (1440×900).

Each run does the same steps:
1. AI Director with 4 clips and a song. The edit was ready in 5.8 s.
2. Selects one of each item kind: root, clip, text, sticker, audio, effect.
3. Taps every tool in that item's toolbar.
4. Opens every panel and counts its controls: buttons, sliders, chips and inputs.
5. Screenshots every panel.

Result: 0 crashes and 0 page errors. Every panel opened.

## 2. What the log showed (v5.0.0), against CapCut, Premiere and Resolve

| Area | v5 had | Gap found |
|---|---|---|
| Root toolbar | 15 tools | No **Overlay / PiP**, no safe-zone guides |
| Clip toolbar | 17 tools | No **freeze frame, reverse, extract audio, copy/paste look**. No auto colour or shot match |
| Clip framing | Follow subject on/off | No **composition** choice (centre, thirds, close-up) |
| Stickers / photos | Position, keyframes, opacity, timing | The Animation panel offered 35 options but **only 4 worked** on stickers (bug). No blend, mask or chroma key. No video layers |
| Text | 20 styles, 33 Pro Titles, In/Out/Loop animations | No **text templates** (style + motion in one tap). Animation **duration fixed** at 0.35 s. No line balancing |
| Audio item | Sync, volume, fades, timing, beats | No **EQ / voice enhance / effects**, no **split**, no **auto-ducking**. No "best part of the song" finder |
| Lyrics editor | Edit, nudge, split, merge, review flags | No **global sync offset**, no **tap-to-sync**, no snap to vocal attacks, no gap closing |
| Export | 720p–4K, 24/30/60 fps, quality, loudness, OTIO/EDL | No **25 fps** (PAL / European TV), no **cover image**, no **audio-only master** |
| AI prompt bar | Cuts, looks, beat effects, text, ratio, logo | Did not understand the pro features (green screen, masks, blends, voice, ducking, framing, freeze, reverse) |
| PC layout | Panel docked at the side from 820 px | OK |

## 3. The company quiz (questions an editing-app company asks itself, answered from the log)

**Q1. Why would someone pick this over CapCut?**
CapCut edits *a* video. BD316 Studio edits *your* video the way your band edits:
- your fonts, colours and logo;
- your DaVinci LUT, title and SFX packs;
- your lyric style;
- editing grammar measured from your own music videos.

It also runs fully offline, with no account, no watermark and no subscription.

**Q2. Where were we behind CapCut on day-to-day editing?**
- Layers (PiP), masks, chroma key and blend modes.
- Freeze, reverse, extract audio and copy/paste attributes.
- Animation timing.
- Text templates.
- Audio effects and ducking.

**v6 closes every one of these.**

**Q3. What do pros (Premiere, Resolve) expect that CapCut hides?**
- Shot matching.
- Auto colour that writes ordinary, editable values (not a black box).
- Proper ducking.
- A 25 fps option.
- A mastered audio stem.
- Interchange with other editors (OTIO/EDL, already in v4).
- Composition control that never crops out the subject.

**v6 adds the first five; composition control is the framing modes in section 4.**

**Q4. What do none of them do well for musicians?**
- Finding the part of the song people will replay. **v6 adds Viral moments**, scored from energy, the first-3-second hit, chorus/drop position, rhythm and repetition.
- Lyric sync that a person can make exact in one pass. **v6 adds Tap-to-sync**, plus snapping lines to vocal attacks.

**Q5. What makes a newbie's export look pro?**
- Defaults that are already right: -14 LUFS, safe zones, readable line breaks, framing that keeps faces in view.
- One-tap fixes: auto-enhance, match all clips, balance lines, close lyric gaps.
- Guides that show where TikTok, Reels and Shorts buttons will cover the video.

**Q6. How does AI help in real time instead of in a separate wizard?**
- The prompt bar now drives every new feature in plain words. Example: *"remove the green screen, circle mask with soft edge, screen blend, enhance the voice, duck the music, close up on the singer"* applies all six changes in one go (tested).
- The 31 QA bots still check every edit.

**Q7. What still stands between us and "best on the market", honestly?**
- Testing on a real phone: speed, memory and the encoder on the Fold 4.
- A generative AI B-roll and voice layer. That needs a paid API or a PC GPU, and Dip's OK before any paid use.
- A licensed music library (none is free to bundle).
- Multi-track video beyond one main track plus overlay layers.

## 4. What v6 built (all tested in `test/v6ui.mjs` + `test/v6.test.mjs`)

**Overlays (PiP)**
- Any video or photo can sit as a layer on top of the main track.
- 15 blend modes.
- 8 mask shapes, with feather, invert, rotate, size and border.
- Chroma key with presets, auto-detect, strength, softness and spill removal.
- Per-layer Filters/LUT, Adjust, Volume, Speed, Flip and Hide.
- "To main track" moves a layer down to the main track.
- The preview and the export render overlays identically.

**Clip tools**
- Freeze frame, Reverse and Extract audio.
- Copy look / Paste look / Paste to all.
- ✨ Auto-enhance.
- 🎯 Match colour: match to one clip, or match all clips.
- Framing panel: follow the subject, plus a composition choice.

**Framing modes**
- Keep as shot, Centre subject, Rule of thirds, or Close-up on face (zooms up to 2.6x and leaves headroom).
- No mode can move the subject out of frame.

**Text**
- 20 text templates.
- In/out animation durations from 0.1 to 2.5 s.
- Apply the animation to all texts.
- ⚖ Balance lines and Aa↔AA case switch.
- All 18 animation styles now work on stickers and layers too (bug fixed).
- 📐 Guides: safe zone, rule of thirds, and the TikTok/Reels/Shorts button areas (preview only).

**Sound**
- 14 Sound FX presets: voice enhance, clean-up, bass, bright, warm, radio, phone, lo-fi, muffled, megaphone, echo, cathedral hall, stadium.
- 3-band EQ.
- Auto-ducking with a depth control.
- Split sound.
- 🔥 Viral moments (7/15/30/60 s), with preview and "Use this part".

**Lyrics**
- Sync offset for the whole song.
- 🎯 Tap-to-sync.
- 🧲 Snap to vocal attacks.
- Close small gaps.
- Balance long lines.

**Export**
- 25 fps.
- 🖼 Full-resolution cover image.
- 🎚 Mastered WAV mix.

**Prompt bar**
- Understands green/blue screen, masks, blends, voice and room effects, ducking, framing, freeze, reverse, guides and auto colour.
