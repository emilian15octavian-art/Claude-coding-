# The page

Read this in step 4.

## Why packs of pictures

A normal video stutters when it is moved by hand, above all backward, and phones differ. Pictures
drawn on a canvas show the exact frame in both directions. Twelve a second is enough for drawn
animation: that is how it is made. Photographic films need more frames and weigh more.

```
python3 scripts/pack-film.py --out site/film --set v:720x1276:37 v1.mp4 … --set o:1440x810:40 o1.mp4 …
```

AVIF at quality 37 to 40 kept ink lines clean at about 25 KB a frame; WebP needed almost twice
that. On our first site: 9.3 MB for a phone, 11.7 MB for a desktop, six clips of five seconds.

One pack per clip, so the first clip is ready while the others travel. The visitor downloads only
the set for their screen. Serve the packs as they are, with a long cache and the version number in
the address. **Budget: under 10 MB for a phone, first picture under 200 KB.** If it is over, lower
the quality, then the size, then the frames, in this order.

## Order of loading

1. HTML with every word in it, CSS, and the still of scene 0 with `fetchpriority="high"`.
2. The other stills. From here on the page already works.
3. Packs, starting with the clip nearest to where the visitor is.

## Scroll and words

- 1.4 to 1.6 screens of scroll per clip. Shorter feels nervous, longer feels stuck.
- The film slows down near each key frame. Words come in when the picture has nearly stopped,
  and are gone before it leaves.
- Words stay in the same corner. Short lines, on a solid shape of the interface's own: contrast can't
  depend on which frame is behind.
- A menu that jumps to every scene, and a visible way to skip to the end.

## An interface from that world

Take shapes, line and colour from the key frames. In a manga page: caption boxes, ink borders,
panels cut at an angle, sound words. Draw one object from the story as the progress indicator (a
moka that fills). Then the states: hover, focus, pressed, disabled, loading. A button must still
look like a button to somebody who has never read a manga.

One interactive moment is worth more than three: something the visitor does with a thumb that
says the same as the product. Give it a keyboard way and an ending without punishment.

## Two traps

- Some hosts and proxies write their own script into your HTML. With a strict
  Content-Security-Policy the browser blocks it, but look for it: compare the page served with the
  page you built, and send `Cache-Control: no-transform` if they differ.
- On a phone the last scene needs the most room: product, one line, one button. Look at that
  scene first at 320 px.

## Without motion

Reduced motion, data saving, no script: sections one after the other, each with its own still.
Build this first and look at it on its own; it must be a good page.

---

Part of Ghost Scroll by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
