# Components

Sixteen ready-made pieces for sites and landing pages. Each is one JavaScript file that defines
a custom element: no dependencies, no build step. Written from scratch for Ghost Studio.

| Tag | What it does | Good for |
|---|---|---|
| `<image-tunnel>` | Images on a curved wall seen from inside; drag, scroll sideways or arrow keys | A hero made of the product's own pictures |
| `<rise-text>` | Text climbs out of a hidden edge, once | One headline per page |
| `<roll-text>` | A link's letters roll over on hover and focus | Navigation, short links |
| `<tint-card>` | The caption takes a faint tint from the image; optional video on hover | Grids of very different images |
| `<print-image>` | A photo in two inks (dots, dither, lines) with a lens onto the original | Editorial images, covers |
| `<sketch-reveal>` | Brush over a picture to uncover the pencil drawing under it | Paintings, illustration, craft, food |
| `<paint-light>` | A lamp follows the pointer and the picture's surface catches it | Paintings, texture, product close-ups |
| `<ink-in>` | A drawing inks itself in, once, when it comes into view | Line drawings, maps, diagrams |
| `<burn-swap>` | One picture burns away to show the next, on a press | Before and after, a reveal |
| `<scrub-text>` | Words darken as the paragraph is scrolled | One statement worth reading slowly |
| `<edge-light>` | Card borders near the pointer catch its light | Grids on dark pages |
| `<scroll-scenes>` | Scenes that travel sideways or fade as the page scrolls | A story in three to six parts |
| `<auto-steps>` | Steps that play one at a time beside a live scene | "How it works" |
| `<image-wall>` | Columns of images that pass each other on scroll | A closing section |
| `<edge-blur>` | The page melts into the edge of the window | Galleries, short pages |
| `<horizon-glow>` | A dark band with one light that leans toward the pointer | The footer |

## See them

`index.html` shows all sixteen. Browsers block modules opened as plain files, so serve the folder:

```bash
npx serve skills/ghost/components
```

## Use one

1. Copy the file into the project. The comment at its top lists the tag, attributes and
   style variables.
2. Load it once: `<script type="module" src="/rise-text.js"></script>`, or
   `import './rise-text.js'` in a bundled project.
3. Write the tag. In React 19 it is used like any element. With server rendering, the
   import is safe on the server and the element wakes up in the browser. TypeScript needs
   the tag declared in `JSX.IntrinsicElements`.

Restyle before shipping: colours, radius, height and type come from the project's tokens,
not from the demo. Use two or three on a page, not all sixteen
([landing-techniques.md](../references/landing-techniques.md) says how to choose).

## What they all do

- Real text and `alt` text stay in the page, so the content survives without JavaScript or
  WebGL.
- They respect reduced motion.
- Nothing loops by default. `drift` on the tunnel or the wall turns looping on and shows a
  pause button; `<auto-steps>` always has one.
- WebGL pieces draw only when something changes and stop off screen.
- Images from another domain need `crossorigin` on the `<img>` and permission from that
  server; otherwise the plain image shows.

A page can hold about a dozen WebGL canvases before browsers drop the oldest. Keep
`<print-image>` and `<paint-light>` to a few per page. `<ink-in>` and `<burn-swap>` play once and
`<ink-in>` then gives its canvas back.

`<scroll-scenes>` needs ancestors without `overflow: hidden` (use `overflow: clip`). When a scene
is taller than the window, or motion is reduced, its scenes stack down the page instead.

## Credit

By Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0. The images in
`demo/` were rendered for this page and carry the same licence.
