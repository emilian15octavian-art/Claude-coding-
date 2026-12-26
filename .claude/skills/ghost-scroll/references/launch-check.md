# Launch check

Read this in step 5. Fill in the third column with what was measured, not with "ok". A line that
wasn't checked says so. This is a working list, not legal advice: for a real shop, health, money or
minors, the user asks a professional.

## It works

| Check | How | Passes when |
|---|---|---|
| Small phone, large phone, tablet, laptop, wide screen | 360, 390, 430, 768, 1280, 1920 px | Nothing cut, no sideways scroll |
| Real phone | iPhone Safari and Android Chrome, one hand | Address bar moving doesn't make the page jump |
| Scroll every way | Slow, flick, drag to the end, back up, reload halfway, Back button | Same place, same picture |
| Turn the phone | Halfway through the story | Right film, right scene |
| Slow network | 4G throttled, empty cache | Words and first picture under 2.5 s |
| Film missing | Block the packs | Stills take over |
| Links, 404, forms | Click all of them | None broken, the 404 leads home |

## Everybody can use it

- Keyboard only: visible focus, sensible order, nothing hidden takes focus.
- Reduced motion on: no film, all the words, all the pictures.
- Text contrast 4.5:1, large text and controls 3:1, measured on the busiest frame.
- Text at 200%: still readable. Zoom isn't blocked.
- One `h1`, headings in order, buttons are buttons, pictures have `alt`, canvas is hidden from
  screen readers because the words are in the page.
- Nothing flashes more than three times in a second.
- Sound starts only from a button, and the same button stops it.

## It is fast

- First view under 500 KB. Film within budget. Measure the totals in the network panel.
- LCP under 2.5 s, CLS under 0.1, INP under 200 ms on a mid-range phone.
- Fonts: your own files, only the letters used, with a fallback of similar width.
- Memory: decoded frames are released. Scroll up and down for a minute on a phone.

## Privacy and cookies

- **List what the page contacts**, from the network panel: fonts, analytics, maps, embedded
  videos. Each one is a third party that receives the visitor's address. Remove what isn't needed.
- **Nothing that needs consent loads before consent**: check cookies, localStorage and requests
  before touching the banner, after "Reject", and after "Accept".
- "Reject" is as easy to find as "Accept". Scrolling is not consent. In Italy, wait six months
  before asking again somebody who said no. The choice can be changed later from the footer.
- **No tracking and no optional storage? Then no banner.** Say so in the privacy page. The best
  cookie banner is not needing one.
- Privacy page in the visitor's language: who you are and how to reach you, what is collected, why
  and on what legal ground, for how long, who receives it, transfers outside the EU, the visitor's
  rights and how to complain. Hosting logs count.
- Forms: only the fields you need, a link to the privacy page, a separate unticked box for the
  newsletter, and a confirmation email.
- Trackers from Meta or Google Analytics in the EU: consent first, always.

## Honest and yours

- Pictures and film: you may use them commercially under the tool's current terms. Checked, with date.
- Characters, names and logos: a web search and a trademark search on the names. Write what was found;
  it isn't legal clearance.
- Fonts, sounds, music, icons: licence saved in the project.
- AI-made pictures are declared where people can see it. In the EU, realistic scenes that could be
  taken for real must be labelled (AI Act, article 50, applied since 2 August 2026).
- An invented business says it is invented. No made-up reviews, prices presented as real, or
  "as seen in".
- A real business shows its legal details (in Italy: name, address, VAT number).

## Safe

- HTTPS everywhere. Headers: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`.
- No keys, tokens, prompts or private paths in the files that go online. Search the build for them.
- Forms protected against spam and against sending the same thing twice.
- Dependencies: none, or up to date.

## Found and shared

- Title, description, canonical address, language, favicon.
- Share picture 1200 × 630 with the title readable at thumbnail size. Paste the link in a chat and look.
- Sitemap and robots, or `noindex` if it's only a demo. Decide, don't forget.

## The day after

- Who gets told if it stops. How to go back to the last version, tried once.
- Costs with ten times the visitors: storage, traffic, plan limits.
- Open it from a phone that never saw it, on mobile data, and read it aloud.

---

Part of Ghost Scroll by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
