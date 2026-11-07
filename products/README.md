# Digital products (private drafts, not published on the site)

- `debt-book/`: **The Debt Book**, the band's story (A5 PDF). `debtbook.html` is the source; yellow ✍️ boxes are
  the parts only the band can write. Regenerate the PDF with Playwright (Chromium → page.pdf, format A5).
- `wallpapers/`: 12 phone wallpapers (1080×2340) with the logo, from the 4 photo sessions.

Plan: sell as a "Founder Pack" on Whop (or Gumroad/Payhip), shared via WhatsApp, the site and the Reels.
- `reels/road-to-10-december.json`: the 14-Reel series (hook / build / payoff / loop, photo, song and start time).
  Render with `scripts/tools/make-reel2.py` (audio-reactive 3-step format: beat pulse, flashes, spectrum bars,
  progress bar, launch banner). Song files are not stored in git; keep the masters safe.
