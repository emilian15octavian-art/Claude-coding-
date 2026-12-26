# Brand images

Load this when the project needs its own pictures: generated photos, illustrations, icons for a
story, or a logo to explore. The user picks the direction; this keeps twenty images looking like
one hand made them.

## Before generating anything

1. **Ask what exists.** Real photos of the real product, place and people come first. Never
   generate something a customer could take as evidence: the actual hotel room, a team, a result.
2. **Write the image grammar**, one line each: subject, viewpoint and lens, light, palette with
   roles, texture, what is always there, what is never there.
3. **Choose what to vary.** When references are involved, name how close to go:

| Distance | Take from the reference | Change |
|---|---|---|
| Far | One principle ("one light, deep shadow") | Everything else |
| Middle | Palette logic and composition type | Subject, setting, objects, details |
| Close | Not without the user's right to it | |

A style shared by many works is fair to learn from. One artist's signature elements, characters
and compositions are not: don't name living artists in prompts, and run
[originality-check.md](originality-check.md) on the result.

## Prompts

- One idea per image. If the prompt has "and" three times, it is two images.
- Order: subject and action, setting, viewpoint, light, palette, material, space left for text.
- Say what you want instead of listing what you don't.
- Keep the grammar word for word across the set, and change only the subject. Reuse one approved
  image as the reference for the rest.
- No text inside generated images. Set it in HTML or Figma.
- Make four to six rough ones, show them as a sheet, let the user pick, then finish that one.

## Illustration style sheet

Fix these before drawing the second one:

- **Colour roles**, three to five: paper, line, main, accent, shadow. Say what each may never fill.
- **Line**: one weight for figures and one for detail, at a stated size. Round or square ends.
- **People**: head-to-body proportion, how faces and hands are simplified, a range of real people.
- **Light**: one side for the whole set. Flat, grain, hatching or halftone, never two of them.
- **Edges**: full scene, spot on empty ground, or framed. One per set.
- **Test**: shrink all to 120px side by side. The odd one out gets redrawn.

Drawing them as SVG keeps them sharp, small and editable. Render and look at each: hands, overlaps
and joints fail most often.

**Isometric and cutaway scenes.** Use one projection for everything (x and y axes at 30 degrees,
no perspective), one unit for heights, one light side. Block the volumes in grey, cut the wall
nearest the viewer, then add detail only where the story is. Draw from back to front.

## Logo exploration

1. Agree three words for what it should say, and where it will live smallest.
2. Sketch wide: 12 to 20 ideas in one colour on one sheet, from different starting points (the
   initial, the object, the action, the place). Number them, so the user can answer "4 and 11".
3. Take two or three further. Redraw as clean vector shapes: few points, even curves, optical
   adjustments by eye. A generated picture is a sketch, not a logo.
4. Test at 16, 32 and 512px, in one colour, reversed, blurred, and as a round avatar.
5. Look for lookalikes in its own market with an image search and tell the user what was found.
   That isn't a legal search; say so.
6. Deliver SVG, plus the clear space and smallest size.

## Check every image

Hands, eyes, teeth, text, reflections, shadows on one side, straight lines that should be
straight, repeated objects that are identical, and anything that looks like a known brand.
Then: right crop on phone and desktop, room for the words, contrast behind them, real `alt` text,
AVIF or WebP at the size used. Keep the prompt, tool and date in the credits file, and be open
that they are generated where it matters.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
