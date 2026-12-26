# Aether: living light behind the site (DIP, 26 Dec 2026)

Ask: "something live like a color spectacle bleedingdebts316 style, not invasive, really aetherial", both day and
night themes, "add anything that makes this better than my idea".

- `.aether` layer in `src/layouts/Base.astro`, styles at the end of `src/styles/global.css`. CSS only, no JS, no
  canvas, no new requests; CSP unchanged (the grain is a data: SVG, already allowed by img-src).
- Three soft lights (band red, wine, gold) drift on 70 s / 95 s / 120 s loops, moved with transform only.
- Extras: a faint cathedral ray from above that sways like a stage light (46 s), and still film grain so the
  gradients never band.
- Night theme glows (screen blend); day theme tints (multiply, about a third of the strength).
- Reduced motion: same light, ten times slower, only breathing. Slow screens: still. Print: hidden.
- Pattern: the aurora / mesh-gradient background common in open-source UI kits, written fresh for our colours.
