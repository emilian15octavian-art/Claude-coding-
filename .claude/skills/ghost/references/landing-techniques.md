# Landing page techniques

How a polished, image-led marketing site gets its feel, broken into parts you can rebuild.
Use it for landing pages, showcases, libraries and catalogues. For the screens inside an
app, [04-polish.md](04-polish.md) comes first and most of this is too much.

Studied from [HorizonX](https://horizonx.so/), a UI and code library, on 23 December 2026:
its public pages in a desktop browser, plus the home page at phone width. The findings are
written in our own words and every snippet below is original. Take the mechanics, never
that site's code, copy, images or look; its terms restrict reuse of its content. The
palette, type and signature still come from the user's direction.

## Pick two or three

A page that uses everything here reads as a demo reel. Choose one signature moment, one
text entrance and one hover detail, and keep the rest still.

| The page needs | Use | Cost |
|---|---|---|
| A first impression made of the product's own work | Image tunnel hero | High: WebGL |
| A headline that arrives with some weight | Masked letter rise | Low |
| A grid of very different images that still looks like one set | Quiet frame, tinted captions | Low |
| To explain a process in one screen | Self-advancing steps | Medium |
| Content that dissolves at the screen's edge | Progressive blur | Medium: GPU |
| Small life in the navigation | Letter roll | Low |
| An illustration or painting worth a closer look | Drawing under the paint | Low |
| A painting or a textured photo that should feel close | Moving light, `<paint-light>` | Medium: WebGL |
| A drawing that appears as if someone made it | Ink, `<ink-in>` | Medium: WebGL, once |
| One dramatic change between two pictures | Burn, `<burn-swap>` | Medium: WebGL, once |
| One paragraph that deserves slow reading | Words that darken on scroll, `<scrub-text>` | Low |
| A grid of cards on a dark page | Light on the edges, `<edge-light>` | Low |
| A story told in distinct scenes | Scroll chapters, `<scroll-scenes>` | High: every scene is designed |
| A closing section that shows range | Drifting image wall | Medium |
| A strong end to a pale page | Dark footer with one light source | Low to high |

**Ready-made versions** of all of these are in [components/](../components/README.md): copy the
file, then restyle it with the project's tokens. The snippets below explain the mechanics,
for when a component doesn't fit.

## The idea underneath: a quiet frame

The interface has almost no colour of its own: white, one near-black (`#171717`), and
opacities of that near-black for everything secondary. All colour comes from the work on
show. That is why dozens of clashing thumbnails can share a page.

- **One ink, several strengths.** Around 72% for navigation, 60% for supporting text, 10%
  for borders, 5% for hover fills. Check AA at each step: 60% of `#171717` on white passes
  for body text, barely.
- **One typeface, weight and tracking do the work.** Headings are bold, leading about
  1.05, tracking about -0.04 to -0.05em. Tracking loosens as size falls and is 0 at
  caption size. A single tight value on `body` is a mistake: it cramps small text.
- **Two type scales.** Fluid `clamp()` sizes for marketing pages, fixed sizes for tool and
  account screens, where text that changes with the window is a nuisance.
- **Radius says what a thing is.** Pills for actions and navigation, about 30px for
  cards, 12 to 19px for things inside cards.
- **Shadows are wide and faint**, near 7% ink, with a 1px hairline doing the real edge.

This suits products that show other people's work. A brand with its own strong world
(food, travel, play) should keep the discipline and swap the neutrals for its own.

## Page rhythm

Hero, three near-identical grids (library, tools, textures), how it works, proof points,
reviews, pricing, questions, image wall with the main action again, dark footer.

- Show the product before explaining it. Real items appear one scroll down.
- Repeat one grid layout with different content instead of inventing a layout per section.
- Alternate dense and airy: full-width grids, then narrow centred columns.
- The price sits on the first button, so the click has no surprise.
- One filled button per view, and a plain text link beside it.

## Motion system

Name the tokens before animating anything. A workable set, close to what was observed:

```css
:root {
  --ease-out-soft: cubic-bezier(.16, 1, .3, 1);
  --dur-hover: 180ms;
  --dur-reveal: 260ms;
  --dur-enter: 520ms;
  --stagger: 24ms;
  --rise: 14px;
}
```

- **Small and quick beats big and slow.** Scroll reveals travel 8 to 14px in about 250ms.
  Only the hero gets longer, 0.7 to 1.1s.
- **Cap the stagger.** Total delay stays under about 400ms however many items there are.
- **Write motion as opt-in**, inside `prefers-reduced-motion: no-preference`. The still
  page is then the default and can't be forgotten.
- **Hidden only once script is ready.** Add the hidden state from JavaScript, so a failed
  script leaves a readable page, not an empty one.
- **Drop `will-change` when the entrance ends.**
- **Page changes are asymmetric** (seen in its settings styles): the old view leaves in about 180ms, the new one arrives
  in about 350ms. Look up View Transitions in [web-guidance.md](web-guidance.md).

## Techniques

### Masked letter rise

Each word is a clipping box; its letters start below the edge, slightly rotated, and rise
in sequence. Split by word first, so lines never break inside a word. Give the box a
little bottom padding or descenders are cut off.

```html
<h1 class="rise"></h1>
```
```css
.rise .word { display: inline-block; overflow: hidden; padding-bottom: .12em; vertical-align: bottom; }
.rise .char { display: inline-block; }
@media (prefers-reduced-motion: no-preference) {
  .rise .char {
    animation: char-rise .85s cubic-bezier(.16, 1, .3, 1) backwards;
    animation-delay: calc(var(--i) * 20ms);
    transform-origin: 50% 100%;
  }
  @keyframes char-rise { from { opacity: 0; transform: translateY(110%) rotate(4deg); } }
}
```
```js
function splitRise(el, text) {
  const label = document.createElement('span');
  label.className = 'sr-only';              // visually hidden, read by screen readers
  label.textContent = text;
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  let i = 0;
  text.split(' ').forEach((word, n) => {
    if (n) visual.append(' ');
    const box = document.createElement('span');
    box.className = 'word';
    for (const letter of word) {
      const c = document.createElement('span');
      c.className = 'char';
      c.style.setProperty('--i', i++);
      c.textContent = letter;
      box.append(c);
    }
    visual.append(box);
  });
  el.replaceChildren(label, visual);
}
```

Letters for the headline only. Supporting text rises by whole words. Put the real text in
the HTML and split it on load; scripts that join letters (Arabic, Devanagari) must be
split by word or left alone. Splitting removes kerning, so compare the two at large sizes.

### Letter roll

On hover a label's letters slide up while a second copy follows from below. One attribute
and a pseudo-element per letter avoid duplicate text in the page.

```css
.roll { display: inline-flex; overflow: hidden; line-height: 1.2; white-space: pre; }
.roll span { position: relative; display: inline-block; }
.roll span::after { content: attr(data-c) / ""; position: absolute; left: 0; top: 100%; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .roll span { transition: transform .3s cubic-bezier(.16, 1, .3, 1) calc(var(--i) * 12ms); }
  a:hover .roll span, a:focus-visible .roll span { transform: translateY(-100%); }
}
```

Put the name on the link (`aria-label`) and `aria-hidden` on the split text. A label on a
bare `span` is not reliably read. Keep it to short links.

### Tinted captions

Every card is the same shape. Under the image, the caption area carries a very faint wash
of the image's own colours, so the card belongs to its picture without a coloured frame.
Extract two or three colours when the image is uploaded, store them with the item, and
pass them as variables.

```css
.card { position: relative; isolation: isolate; overflow: hidden; border-radius: 30px;
        border: 1px solid rgb(23 23 23 / .08); background: #fff; }
.card::before { content: ""; position: absolute; inset: 0; z-index: -1; opacity: .08;
  background: radial-gradient(circle at 20% 80%, var(--c1), transparent 55%),
              radial-gradient(circle at 80% 90%, var(--c2), transparent 55%); }
```

Keep it under 10% so text contrast doesn't depend on the picture. A video preview can fade
in over the image on hover (about 450ms), fetched only on hover and never on touch.

### Progressive blur

Content melts into the bottom of the window instead of being cut. Stack about six layers,
each with twice the blur of the last, and mask each to its own overlapping band.

```html
<div class="edge-blur" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
```
```css
.edge-blur { position: fixed; inset: auto 0 0; height: 96px; pointer-events: none; z-index: 10; }
.edge-blur i { position: absolute; inset: 0;
  backdrop-filter: blur(var(--b));
  mask-image: linear-gradient(transparent var(--from), #000 calc(var(--from) + 16%),
              #000 calc(var(--from) + 32%), transparent calc(var(--from) + 48%)); }
.edge-blur i:nth-child(1) { --b: 1px;  --from: 0%; }
.edge-blur i:nth-child(2) { --b: 2px;  --from: 16%; }
.edge-blur i:nth-child(3) { --b: 4px;  --from: 32%; }
.edge-blur i:nth-child(4) { --b: 8px;  --from: 48%; }
.edge-blur i:nth-child(5) { --b: 16px; --from: 64%; }
.edge-blur i:nth-child(6) { --b: 28px; --from: 80%; }
@media (prefers-reduced-transparency: reduce) { .edge-blur { display: none; } }
```

Hide it at the top and bottom of the page. It blurs real text people are trying to read,
so keep it short, and drop it on long reading pages and on phones that stutter.

### Self-advancing steps

Steps on the left, one live mock of the interface on the right. The active step opens, a
thin line fills beside it for about 6.5s, then the next takes over. The mock acts the step
out: a query types itself, a button presses, a progress bar completes.

- The line is the timer: advance on its `animationend`, so the two can't drift apart.
- Pause on hover, on focus inside, and when off screen. Stop for good once someone
  clicks a step.
- Steps are real buttons with `aria-expanded` and `aria-controls`.
- With reduced motion nothing advances and every mock shows its finished state.
- It moves by itself for more than 5 seconds, so WCAG 2.2.2 requires a way to pause it.

Build the mock from the product's real components, not a video. It stays sharp, weighs
little and can't go out of date unnoticed.

### Image tunnel hero

A ring of images seen from inside: small and flat in the centre, larger and bent toward
the edges, with blur and slight colour fringing at the sides. It works because the
pictures are the product.

1. Place planes on the inside of a cylinder with the camera near its axis (three.js or OGL).
2. Subdivide each plane and bend it in the vertex shader, or the edges look folded.
3. In the fragment shader, round the corners, then add blur and a small red/blue offset
   that grow with distance from the centre. The centre stays sharp.
4. Move one angle value with drag, sideways scroll and arrow keys, and ease toward it.
5. Fade the canvas in when its textures are ready; hold its space so nothing jumps.
6. Render in a worker with `OffscreenCanvas` where supported, cap pixel ratio near 2, and
   stop drawing off screen.

Around it: `touch-action: pan-y` so the page still scrolls, a named region, a hidden list
of what the images are (names, not "Image 1"), a still image when WebGL is missing, and a
pause button everyone can see. A cheaper version with CSS 3D transforms gives most of the
effect for about ten images, without the bend.

### Drifting image wall

Columns of work drift slowly in alternate directions behind the closing call to action,
faded top and bottom with a mask. Each column holds its list twice and moves by exactly
half its height, so the loop has no seam. Start it only when visible, hide the duplicate
from assistive tech, and use three columns on phones, six on desktop.

### Dark footer with one light source

A pale page ends in black, with one grainy glow like a horizon. Contrast does the work: it
appears once. A radial gradient plus a small noise image is enough; the grain also hides
banding. A shader is only worth it if the light responds to something.

### Drawing under the paint

Brush over a painting and its pencil drawing appears, then the colour flows back. It rewards
curiosity and says how the picture was made, so it suits art, craft and food. It adds nothing
to a stock photo.

- The picture and the drawing share one crop, or the lines slide against the paint.
- Space the brush marks by distance, not time, so quick and slow strokes look alike.
- Stop drawing frames when the last mark has dried.
- A visible button shows the whole drawing, for keyboards and touch.

`<sketch-reveal>` makes the drawing from the picture. For a hero, a real drawing is better.
Idea seen in Meng To's [reveal-ink-on-hover](https://github.com/MengTo/Skills) (MIT); the
method and code here are our own.

### Scroll chapters

The page stays in place while scrolling moves through scenes. Most versions break on refresh,
the back button or a dragged scrollbar, because they count wheel movements. Work out the
scene from the scroll position every time instead, and store nothing:

```js
const HOLD = 1.15, MOVE = .85;               // screens spent resting in a scene, and crossing
function sceneAt(y, scenes) {                // y = scrolled distance / window height
  const span = HOLD + MOVE, i = Math.min(scenes - 1, Math.floor(y / span)), rest = y - i * span;
  return { scene: i, hold: Math.min(1, rest / HOLD),
           move: i === scenes - 1 ? 0 : Math.min(1, Math.max(0, (rest - HOLD) / MOVE)) };
}
```

- Let scenes rest longer than they move. People read while nothing travels.
- Never capture the wheel or force snapping; keys, touch and find-in-page stop working.
- Scenes off stage get `inert` as well as being hidden, so nobody tabs into them.
- With reduced motion, or a scene too tall for the window, they simply follow each other down the page.
- Test forward, backward, a jump to the end and a refresh halfway. All four must agree.

`<scroll-scenes>` does all of this. To plan the story itself, use [scroll-stories.md](scroll-stories.md).
Adapted from the approach in Meng To's
[horizontal-scroll-scenes](https://github.com/MengTo/Skills) (MIT), which goes much further.

### Light, ink and fire

Three effects that act on a picture, so the picture has to be good first. Use one per page.

- **Moving light** suits visible brushwork, cloth, stone and paper. The relief is guessed from the
  picture's light and dark, which is subtle by design; supply a normal map for a real surface.
- **Ink** suits line drawings on an empty ground. It plays once, when it comes into view.
- **Fire** is a statement: before and after, old and new. Only on a press, never on a timer.

## Where this meets the Studio rules

The Studio rules say single-pass motion, nothing that loops. The tunnel's drift, the wall
and any running row of reviews break that. Default to the still version, moved by the
visitor's own drag or scroll. Use the looping one only if the user asks, and then slow,
paused off screen, with a visible pause button. Blinking carets become steady ones.

## What not to take

Seen on the same site, worth avoiding:

- **Page weight.** About 5,600 elements, 490 KB of HTML and 115 script files on the home
  page. Splitting every link into doubled letters is a large part of that count. Use
  `content-visibility: auto` with `contain-intrinsic-size` on sections below the fold, as
  it does, but send less in the first place.
- **Navigation with a see-through bar.** Headings slide behind the logo and menu and
  collide with them. Give the bar a surface, or hide it while scrolling down.
- **Three interruptions at once.** Offer bar, cookie notice and a video card compete with
  the headline on a first visit. Allow one, and only after some interest is shown.
- **A pause button only keyboard users can find.** Moving content needs a visible one.
- **Small touch targets.** At phone width 53 of 144 visible links and buttons were under
  44px tall.

## Check before the gate

- Script off: all text is there. Reduced motion on: nothing moves, nothing is missing.
- Keyboard: every moving thing can be reached, paused and left.
- A mid-range phone scrolls smoothly with the blur and the canvas on screen together.
- Cover the signature moment with your hand. The page should still say what it is.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
