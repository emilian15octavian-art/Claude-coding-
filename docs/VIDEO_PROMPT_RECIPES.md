# Video prompt recipes

Idea source: [Hermes video guide](https://agentos.guide/free/marquee-hermes-11-video/), rewritten in our own words for our tools.
House rules first: check the price, DIP says yes before paid generation, no AI faces of the band, never call the music AI.

1. **One performer, six shots.** Write the storyboard first: wide, close-up, overhead, side, detail, wide again. Same person, same clothes, same light direction in every line. Approve the storyboard, then render.
2. **Object orbit.** One reference picture of one object (helmet, amp, vinyl). "Slow circle around it, background still, object unchanged." Good for testing a model cheaply.
3. **3D object for the site.** One clear subject on one simple base (example: a crystal dragon on stone). Check it from the back and below before using it.
4. **Walking character.** Rig the 3D model, preview a walk, and watch the feet from the side: sliding feet mean the rig is wrong.
5. **Before and after in Blender.** Same camera move twice, change only one thing (coral cube, then blue cube). The cut feels like magic because nothing else moved.
6. **Office of agents.** Hermes Office shows agents at work as a small 3D office. PC only: `hermes plugins install Adolanium/hermes-office/catalog --enable` after a scan.

**MiniMax H3** (in Higgsfield as `minimax_h3` 2K and `minimax_h3_max` 480p/768p, 4-15 s, start/end picture, picture/video/audio references):
get the format with `node scripts/agents/library.mjs get h3-prompt-writing`. Its shape: what is seen and heard over time, then the overall sound, then the music.
For our songs use the real track as `audio_references` or lay it in afterwards; never let the model write music.

**Mitosis** (https://mitosis.be-of-dao.com/): drop a band song in, press M to hide the panels, screen-record. Real music, no AI picture needed.
