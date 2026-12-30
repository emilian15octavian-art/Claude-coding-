# Launch film

Optional, in Phase 5, when the user wants a short film or a moving demo of what was built. The
prototype already holds every scene; the film is a way of showing it.

## Agree first

Length, shape and where it will be seen: 16:9 for a site, 9:16 for phones, 4:5 for feeds. Voice,
captions only, or silent. Who speaks. Anything that costs money (voice, music, generated shots) gets
an estimate and the user's yes before it is spent. Nothing is posted anywhere without their yes.

## Write it

Make a list of facts the film may state, each with where it comes from. Nothing else goes in.

| Part | Share of the film | Its job |
|---|---|---|
| Hook | First 3 seconds | The problem or the result, on screen. No logo, no "introducing" |
| Benefit | 15% | What is different once you have it |
| How | 60% | Two to four real steps, in the real interface |
| Ask | 10% | One thing to do, and where |

- Speak about 2.6 words a second: 30 seconds is about 75 words, a minute about 150.
- Write for the ear, read it aloud, cut what you stumble on.
- Next to each line write what the picture does, and the word it lands on.
- Someone watching on mute must still follow it.

## Make every frame a function of time

Build scenes as a web page with the product's real components and one function,
`frame(t)`, that sets everything from the time in seconds. No CSS animations or timers inside. The
same `t` then always gives the same picture, so frames can be captured one by one at full quality,
a changed line means moving one number, and only the changed scenes render again.

```js
const beat = (t, at, length = .5) => { const p = Math.min(1, Math.max(0, (t - at) / length)); return 1 - (1 - p) ** 3; };
window.frame = (t) => {
  title.style.opacity = beat(t, .2);
  sheet.style.transform = `translateY(${(1 - beat(t, 2.1)) * 100}%)`;   // lands on the word "book"
};
```

Step the page in a headless browser, screenshot each frame, and join them with ffmpeg. Render at
twice the size and scale down. Try ten seconds end to end before building the rest.

## A demo that plays on the page

Often better than a video: a window on the site where the product acts itself out.

- One fixed size inside, scaled as a whole to fit, so nothing reflows.
- Three to five steps of 4 to 8 seconds, each showing one result. Real labels, believable data.
- The pointer moves, stops, then presses. The interface answers the press, not the clock.
- `<auto-steps>` has the timing, the pause button and the reduced-motion version. It plays once
  and rests on the result.
- Mark it as a demo if it could be taken for a live account.

## Watch it like an editor

1. With sound, without looking: missing words, wrong stress, uneven volume.
2. Without sound: is every step clear?
3. Frame by frame at each cut and landing: does the picture arrive with its word?
4. At phone size: is the smallest text readable? Is anything under the app's own buttons?
5. Check every claim, price and screen against the list and the shipped build.

Write faults as time, what is wrong, the fix. Separate faults from taste, and let the user decide
taste. Fix the faults, then watch the whole film again.

**Deliver** the film, a version without music, captions as a file, a still for the cover, the
script, and credits for the voice, music and any generated picture.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
