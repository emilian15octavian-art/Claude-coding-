# BD316 Studio: from 1 to 100

An app designer's honest view of what a CapCut-class editor needs, and where BD316 Studio stands
after v3.0.0 (17 Dec 2026). Scores are out of 10 per area; the weighted total is the "1 to 100".

## Where we are: 78 / 100 (v8.0.0; v7 summed to 77, v6 to 74.5, v5 to 71, v4 to 68, v3 to 63)

v8 was a reliability release: 100 numbered checks done the way a person uses the app (typing on the keyboard,
drags, taps, reloads, export) found 9 real bugs (typed text lost, ✕ and trim handles dead, drags dropping the
finger, short blocks unmovable, QA bots rewriting the user's words), plus a talking-video test found the clip
voice going silent after the first play. All fixed; brand kit for any artist; 💬 Auto captions from speech.
Text/captions 9 → 9.5, AI team + QA 8 → 8.5. The phone speed/stability row is unchanged: still never measured
on a real phone.

v7 added: multi-row timeline with drag anywhere (time and row, clip ↔ overlay), split/delete/snap/fit bar, resizable
timeline; Director picker (short or long, 4 versions to watch, more ideas, keep all); 118 looks, 64 effects, 105 built-in
sounds, 54 text animations; all 2,054 of Dip's DaVinci LUTs and 1,739 pack sounds compressed inside the app (57 MB).
The APK is now about 95 MB because of the packs: that is part of the speed/stability gap below.

| Area | Weight | Now | What a 10 looks like | Gap |
| :--- | ---: | ---: | :--- | :--- |
| Core editing (timeline, trim, split, reorder, undo) | 15 | 9.5 | Frame-accurate scrubbing, multi-track overlays (picture-in-picture), ripple delete, keyframes on every property, 60 fps preview | v4: keyframes on text/stickers/logo. Next: keyframes on clips; PiP video track; ripple modes |
| Auto-edit (Director, templates, beat sync, lip-sync) | 15 | 9.5 | One tap from gallery to a post-ready video that the band would post unchanged | v5: editing grammar (10 Director styles) + retention engine for shorts. Next: real-device tuning; learn from which drafts get posted |
| Text, lyrics, captions | 10 | 9 | Word-level karaoke from the song itself, 100+ styles, per-word animation | v5: on-phone Whisper lyrics + sheet alignment + lyric editor. Next: confirm speed on the Fold 4; more styles |
| Look (filters, LUTs, effects, transitions) | 10 | 9.5 | Drive LUT packs on the phone, 1000+ effects, masks | v4: Drive LUT packs on the phone + Look Arc. Next: masks and blend modes on clips |
| Sound (music, SFX, stems, loudness) | 10 | 8.5 | Stems on the phone, auto-duck, beat-matched SFX, -14 LUFS exact | v4: SFX Director + export at -14.0 LUFS. Next: on-phone stems |
| AI team + QA (bots, review panel, auto-fix) | 10 | 8 | Critics that learn from real post results; one-tap fixes for everything they flag | Results loop from Instagram/TikTok insights back into the critics |
| Speed and stability on phones | 15 | 4 | Cold start under 2 s, 1080p export in real time on a mid-range phone, zero crashes, crash reports | Never measured on a real phone yet; APK is about 29 MB; no crash reporting |
| Publishing (sizes, captions, schedule) | 5 | 5 | Post to every account from the app with the hive's slots | Hand-off to the site hive from inside the app |
| Onboarding and design polish | 5 | 4 | First video in 60 s without reading anything; accessible (screen readers, contrast) | Guided first run; accessibility review |
| Trust (privacy, licences, credits) | 5 | 6 | Every asset licensed and credited, privacy policy, no data leaves the phone unasked | Privacy policy and store listing |

## The next 45 points, in order

1. **Real-device pass on the Fold 4 (+10).** Measure import, face scan, lip-sync, export time and memory on the
   phone; fix what is slow. Add crash and timing reports that stay on the phone and can be shared with one tap.
2. **Learn from results (+8).** Pull the band's post metrics (through the site hive) and feed them to the Director
   and the review panel: which hooks, lengths and looks actually performed.
3. **Keyframes on every property (+4).** v6 shipped overlay layers (PiP); next: keyframes on clip scale/position/colour and a second full video track.
4. **On-phone stems (+4).** v5 shipped on-phone Whisper lyrics; a small stem model on the phone is next.
5. **Two-pass loudness (+2).** v6 shipped auto-ducking and voice/EQ effects.
6. **Text behind subject (+2).** v6 shipped masks, blend modes and chroma key; next: AI matte so text sits behind the singer.
7. **Hive hand-off button (+3).** "Send to the site studio" posts the export to the hive queue for Dip's approval.
8. **Guided first run + accessibility (+3).**

## Rules we hold ourselves to

- If it is not good enough for Bleeding Debts 316 to post, it is not good enough to ship.
- Every release is tested end to end through the real buttons (A-to-Z test), on the files packed into the APK.
- Free and open source first; every third-party piece listed with its licence in `docs/STUDIO_REPOS.md`.
