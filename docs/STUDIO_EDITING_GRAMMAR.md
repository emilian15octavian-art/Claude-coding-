# BD316 Studio: editing grammar and retention rules (v5)

This page explains what the Director styles and the retention engine do, and where each rule comes from.
They are **rules written into code** (`studio/public/cut/grammar.js`, `studio/public/cut/retention.js`), not a model
trained on other people's videos. No specific music video is copied. They are craft principles that editing
books and courses teach.

## Long form: the grammar behind the 10 Director styles

| Rule | What the editor does | Source of the principle |
|---|---|---|
| Shot-size variety | Wide, medium and close shots alternate. Two shots of the same size from the same take never follow each other. | Standard continuity editing; Walter Murch, *In the Blink of an Eye* (emotion and rhythm first; avoid jump cuts) |
| 30-degree rule (proxy) | A cut must change the framing clearly. Here that means a different take or a different shot size. | Standard continuity editing |
| Cut on action | Prefer leaving a shot while something moves (motion peak at the out-point). | Cutting on action, a basic technique in every editing course |
| Establish, then go in | Each new song section opens on a wider shot, then tightens. | Classical scene coverage: master shot, then singles |
| Singer on the vocal | Close-ups while the voice is on. Wider shots and B-roll in instrumental parts. | Music-video performance coverage (uses the singing map from v3) |
| Breathing | Shots at section starts are held longer, except in choruses and drops. | Rhythm and pacing (Murch; Karen Pearlman, *Cutting Rhythms*) |
| Final-chorus escalation | The last chorus cuts 1.5–3× faster than the first. | Pacing builds to the climax |
| Epic build | Shot sizes walk from wide to close across the song. | Progressive coverage |

The 10 styles: Performance Classic, Story Intercut, One-Take Feel, Rhythm Montage, Cinematic Slow Burn,
Live Concert Film, Lyric-Led, Metal Energy, Found Footage VHS and Epic Build. Each one is the same engine with
different weights (`GRAMMAR` in grammar.js) and its own phases, look and sound.

**Measured** (unit test `test/v5.test.mjs`: 12 takes at 3 shot sizes on a 5.5-minute song, with the takes sorted
by size so a simple rotation can't alternate sizes by luck):

- Performance Classic: same-size cuts drop from 63 to 14.
- Rhythm Montage: same-size cuts drop from 134 to 22.
- Epic Build: shot sizes move from wide toward close across the song.
- All styles: no jump cuts, and all 12 files are used.

## Short form: the retention engine

These are standard attention techniques for short video. ("CIA methods" is not a real editing method; these are
the real ones.)

1. **Hook by 1 s.** Text on screen in the first second, and the first cut within about 1.8 s.
2. **Pattern interrupts.** Something visibly changes at least every 3.2 s: a cut, a zoom punch, a flash or new
   text. Dead stretches get a punch or flash on the nearest beat.
3. **Open loop, then payoff.** A small line ("wait for it ↓") runs until the drop. The drop gets a punch.
4. **Loop seam.** The last shot ends on the frames just before the first shot, so a replay looks continuous.
5. **Readable text.** About 3 words per second on screen.

The engine is on for shorts by default (Settings → Brand defaults → Retention engine). The QA army's 🧲 Retention
bot fills dead stretches before export; for the loop seam it only suggests the change. Score: `retentionReport()`,
0–100, shown after each auto-edit.

## Limits

- Shot size comes from face and person detection. B-roll with no person counts as a wide shot.
- With the "every file before any repeats" rule, the epic build's wide-to-close walk is moderate rather than strict.
- These rules make edits *watchable*. They don't guarantee reach. Check real numbers per post and keep what works.
