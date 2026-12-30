# Scroll stories

Load this when scrolling is meant to tell something: a product being assembled, a day passing,
a walk through a place. For ordinary sections that fade in, [landing-techniques.md](landing-techniques.md)
is enough.

## Write it before building it

One row per scene. If a row has nothing in "What changes", cut the scene.

| Scene | The visitor learns | What changes on screen | Words | Rest | Phone version |
|---|---|---|---|---|---|
| 1 | It arrives flat | Closed box, one light | "It ships flat." | 1 screen | Same, cropped to the box |
| 2 | Four parts, no tools | Lid lifts, parts separate | "Four parts. No tools." | 1.5 screens | Parts stacked |

Three to six scenes. Show the ledger to the user before drawing anything. The page must still
make its case to someone who reads only the words, in order.

## Choose the picture

| The change is | Use | Watch for |
|---|---|---|
| Text, cards, interface states, diagrams | HTML and SVG | The best default: sharp, light, readable |
| Whole scenes in turn | [`<scroll-scenes>`](../components/README.md) | Each scene must fit a phone screen |
| Photographic and continuous | Video moved by scroll | Needs a keyframe every few frames, or it stutters backward |
| Exact frames matter | Image sequence, 60 to 120 frames | Load the current frame first, then its neighbours |
| The visitor also turns or opens things | Live 3D, see [3d.md](3d.md) | The heaviest |

## One number

Everything on stage is a function of one value between 0 and 1, worked out from the scroll
position each time. Nothing is counted, queued or remembered.

```js
const clamp = (v) => Math.min(1, Math.max(0, v));
const progress = (section) => {                       // 0 when it pins, 1 when it releases
  const box = section.getBoundingClientRect();
  return clamp(-box.top / Math.max(1, box.height - innerHeight));
};
const part = (p, from, to) => clamp((p - from) / (to - from));   // one beat inside the story
```

`part(p, .2, .4)` runs the lid; `part(p, .4, .6)` runs the parts. Reversing, jumping and
reloading then work without extra code. Put easing on the beat, not on the scroll.

- The section is tall, and its stage is `position: sticky; top: 0; height: 100svh`. An ancestor
  with `overflow: hidden` breaks sticky; use `overflow: clip`.
- Listen to `scroll` passively, draw once per frame, and stop when the section is off screen.
- Where CSS scroll-driven animations are supported they do this without script. Check support
  in [web-guidance.md](web-guidance.md) and keep the still page as the fallback.
- Leave native scroll alone: no wheel capture, no forced snapping, no smooth-scroll library.

## Pace

- Rest longer than you move. A scene holds while its words are read: about 1 screen of scroll
  for a short line.
- One thing moves at a time. The words change after the picture settles.
- Under about 4 screens in total for one story, or people feel trapped. Show how far along they
  are, and let them skip it.
- Text never travels while it is meant to be read.

## Without motion

With reduced motion, no script, or a window too short for the stage, the scenes follow each
other as plain sections, each with its own still picture. Build this version first: it is also
the phone fallback, the print version and what search engines read.

## Check before the gate

Scroll slowly down, then slowly up. Flick. Drag the scrollbar to the end. Reload halfway.
Press Back into the page. Resize halfway. Use only the keyboard. Every route to the same
position must show the same picture. Then `motion-check.js`, a real phone, and reduced motion.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
