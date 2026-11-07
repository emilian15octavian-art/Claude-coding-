# Maintenance: how the site is checked and published

> **Calm mode (since November 2026).** The previous GitHub account was suspended, most likely because of too much
> scheduled automation (an uptime check every 10 minutes, nightly commits, bots visiting other websites).
> So there are **no scheduled bots any more**. Nothing runs by itself: the site is checked and published only when a
> change is made. Do not add frequent scheduled jobs to any code host again.

> **The golden rule:** a failed check never breaks the live site. Cloudflare's build command is `npm run check:deploy`:
> it builds the site and runs every check; if one fails, **nothing is deployed** and visitors keep the last working
> version until it is fixed. (The two browser checks, accessibility and interactive parts, run with `npm run check`
> before every push, because Cloudflare's build machine has no browser.) Node 22 and Wrangler are pinned, so a change
> on Cloudflare's side cannot silently break a deploy.

## How a change goes live

1. Edit the content files, then run `npm run check` (all checks below).
2. Push to the code host. Cloudflare Workers Builds builds and deploys it automatically, or deploy by hand with `npx wrangler deploy`.
3. If you want an uptime alert, use **UptimeRobot** (free, outside the code host; see below), never a scheduled workflow.

## The one scheduled job: weekly self-check 🐒

Every **Monday 06:17 UTC** Cloudflare runs `worker/health.js` (a free Cron Trigger, inside Cloudflare, not on the code host).
It loads 13 pages, opens each band profile link once, tests the fan wall storage and Mr. D.O.M.'s AI, and checks the admin key is set.
The result is shown at the top of the **admin page** (`/admin/` → *Site health*), with a ✅/🟡/🔴 history of the last weeks.
You can also tap **Run check now** (at most once every 10 minutes).

**Logs:** Cloudflare dashboard → Workers → claude-coding → **Logs** (free) shows errors if something misbehaves.

**No phone alerts** (turned off on purpose): everything is shown on the admin page instead.
**Ko-fi reminder:** the admin page has a *To do* box; the weekly check reminds you until Ko-fi is ticked off.

## QR code (Press page → QR code)

The code encodes `<site>/qr` (short = big dots = fast scans); the Worker sends each visitor to the Links page in their
phone's language. Files in `public/press/`: PNG, PNG with logo, SVG (print) and an A4 PDF (poster + 12 stickers of 5 cm),
all black on white with the standard 4-module border. Already printed codes never need to change. If the website address
ever changes, run `node scripts/tools/make-qr.mjs` (it regenerates and the old /qr keeps working while the old address exists).

## Posting videos and reels (admin page)

- **🔗 Reel link:** in Instagram/TikTok/YouTube/Facebook tap *Share → Copy link*, paste it, post. Fans see a tap-to-play
  card; nothing loads from that platform until they tap (privacy). Instagram reels and posts, TikTok videos, YouTube
  (also Shorts) and Facebook videos/reels are accepted; any other link is refused.
- **🎬 Video (upload & edit):** choose a video from the phone, then trim (start/end), pick a format (Reel 9:16, square,
  feed 4:5, wide 16:9, original) and crop position, add a caption and the band logo, mute, choose quality and tap
  *Apply edits*. *Download* saves the edited clip (MP4 on iPhone and recent Chrome) to post on Instagram/TikTok yourself.
  Max 24 MB per video (about 1 minute at "Standard"); videos are stored free in Cloudflare KV and stream on iPhones.
- **Show it on:** fan wall (home), Videos page (*Latest clips and reels*), or both. The newest 30 posts are kept.

**Rules that keep the accounts safe:** at most one scheduled job, at most once a week; no automatic commits; no bots that
search or crawl other websites on a timer; no CI pipelines on GitLab (there is no `.gitlab-ci.yml` on purpose).

**Updates (libraries, dates, copyright year):** done by hand about once a month: update, run `npm run check`, push. Cloudflare
rebuilds the site on every push, which also moves past shows to the archive.

The old helper scripts (`scripts/bots/`: profile hunter, Mr. D.O.M. exam, newsletter draft, link check) still exist and
can be run **by hand, now and then** (`node scripts/bots/<name>.mjs`), but they are no longer scheduled.

## The checks (run on every push, and with `npm run check` on your computer)

| # | Check | What it makes sure of | Command |
|---|---|---|---|
| 1 | **Build** | The site builds with zero errors **and zero warnings**; types are correct | `npm run check:build` |
| 2 | **Content** | Every content file matches its rules (required fields, valid dates, prices, `https://` links, photos that exist). Lists placeholders and missing details | `npm run check:content` |
| 3 | **Translations** | Every text key exists in all 8 languages, nothing is empty, nothing is accidentally left in English, `{placeholders}` are kept. Lists content that falls back to English | `npm run check:i18n` |
| 3c | **Duplicate photos** | No two gallery photos are the same frame (a picture fingerprint that ignores colour grading, sharpening and small crops) | `npm run check:photos` |
| 4 | **HTML** | Every page is valid HTML | `npm run check:html` |
| 5 | **Links** | No broken internal link, anchor or image in any language | `npm run check:links` |
| 6 | **Structured data** | Every JSON-LD block parses, uses real Schema.org types and has the fields Google needs for the band, events and products; the band is one entity in all languages | `npm run check:jsonld` |
| 7 | **hreflang** | Every page lists all 8 languages + x-default, each pointing to a real page that links back; canonical URLs; the sitemap matches | `npm run check:hreflang` |
| 8 | **Accessibility** | axe-core WCAG 2.2 AA tests on key pages in English, Arabic (right-to-left), Russian and Greek, at phone and desktop width, dark and light mode; no sideways scrolling; touch targets at least 44×44 px | `npm run check:a11y` |
| 3b | **Spelling** | Every visible word on every page in all 8 languages (cspell dictionaries). Band words and names are in `src/content/i18n/spelling-allowed.txt`: add a word there if it is spelled right on purpose | `npm run check:spelling` |
| 8b | **Interactive parts** | Menu, language suggestion, theme toggle, click-to-load videos, lightbox keys (also mirrored in Arabic), 404 language; and **no request to another website before the visitor clicks** (GDPR) | `npm run check:interactive` |
| 9 | **Lighthouse** | Mobile scores ≥ 95 in Performance, Accessibility, Best Practices and SEO; LCP < 2.5 s, CLS < 0.1; budgets: JS ≤ 30 KB, CSS ≤ 40 KB, fonts ≤ 185 KB, images ≤ 400 KB, page ≤ 700 KB, zero third-party requests | `npm run check:lighthouse` |
| 10 | **Security** | No high/critical vulnerable dependencies, the `_headers` file has HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy and frame protection, security.txt is valid, no secret keys in the files | `npm run check:security` |

Reports are written to the `reports/` folder (and attached to each GitHub run as **check-reports**).

## Common alerts and how to fix them

**"… data does not match collection schema" / "Expected …"**
A content file has a wrong or missing field. The message names the file and the field. Typical causes: a date not in `YYYY-MM-DD` format, a link without `https://`, a price written as `"50 lei"` instead of `50`, a missing comma.

**"image not found" / "Could not find requested image"**
The path in the content file does not match the photo's file name. Paths are case-sensitive: `Photo.JPG` ≠ `photo.jpg`.

**"… is not valid JSON"**
Usually a missing or extra comma, or a missing quote. Paste the file into <https://jsonlint.com> to see the exact spot.

**"fr.json: missing key …" / "still in English"**
A new text was added to `en.json` but not to another language. Add the translation to that language's file. If the text really is the same (a name or an international word), add it to `src/content/i18n/_allowed-identical.json`.

**"links to /fr/… which does not exist"**
A link in a text or content file points to a page that does not exist. Fix the address. Page addresses per language are in `src/i18n/routes.ts`.

**"MusicEvent … is missing …"**
A show is missing a detail Google needs (venue street, city, country, ticket link or price). Fill it in the show's file.

**"Lighthouse … failure"**
Usually a photo that is too large or a new embed. Use photos straight from the camera (the site resizes them), and use the built-in video and player components. Open the HTML report in *check-reports* to see which file is too big.

**"npm audit: … high vulnerabilities"**
A library has a security fix. Wait for the Dependabot pull request (Mondays) or run `npm audit fix` and push.

**"future show without a ticket link" / ticket link answers 404**
The ticket shop changed its address or the event sold out and was removed. Update `ticketUrl`, set `"status": "soldout"`, or set `"free": true`.

**Weekly: "… is broken (404)"**
A streaming or social link no longer works. Update the address in `band.json` → `profiles` or in the release file. Social networks sometimes block checkers (403/429); those are listed as notes and only need a quick manual check.

**"🔴 Site is down"**
1. Open the site yourself. If it works, it was a short glitch and the issue closes itself.
2. Check <https://www.cloudflarestatus.com>.
3. Cloudflare dashboard → **Workers & Pages** → **claude-coding** → **Deployments**. If the latest deploy is broken, choose the previous one → **Rollback**.

**"Cloudflare secrets are not set yet, so nothing was deployed"** (a warning, not a failure)
Finish step 3 of LAUNCH-CHECKLIST.md.

**SSL certificate expires soon**
Cloudflare renews `pages.dev` certificates automatically. If this appears for more than a week, contact Cloudflare support (free plan has community support).

## Things to remember

- **Every year:** update `Expires:` in `public/.well-known/security.txt` (the security check warns 30 days before). Review the legal pages and the `updated:` dates.
- **Mr. D.O.M. (the chat 🐒)** runs on Cloudflare Workers AI's free daily allowance. If it is used up, he answers from a built-in FAQ until midnight UTC. The free plan never bills. He reads `/dom/<language>.txt`, which is rebuilt from your content files on every deploy (pages, songs, videos, shows and the FAQ), so he learns new songs, shows and FAQ answers automatically. When he does not know something he says so and offers the visitor a pre-filled contact form, so the question reaches you; add the answer to the FAQ and he knows it from then on.

## Optional: status page and faster uptime alerts

- **Upptime** (free, 5-minute checks, public status page): see `upptime/.upptimerc.yml` for the 3 setup steps.
- **UptimeRobot** (free plan, 5-minute checks, e-mail alerts): <https://uptimerobot.com> → Add New Monitor → HTTP(s) → `https://claude-coding.bleedingdebts316.workers.dev/health.json` → keyword monitor for `"status": "ok"` → add your e-mail as alert contact.

## Run the checks on your computer

```bash
npm install
npx playwright install chromium   # once, for the accessibility and interaction checks
npm run check                     # everything except Lighthouse
npm run check:all                 # including Lighthouse (uses your Chrome; set CHROME_PATH if not found)
```

## Fan wall (home page) and Support box

- **Post as the band:** open `/admin/` on the site, enter the admin key, write a message and optionally add a photo (it is resized automatically). You can delete any post or comment there.
- **The admin key** is the secret `ADMIN_KEY` in Cloudflare → Workers & Pages → **claude-coding** → Settings → Variables and Secrets. Change it there any time.
- **Fans can only react and comment.** Every comment is checked before it appears: word filter (8 languages, disguised spellings too), Cloudflare's Llama Guard safety model, a toxicity check and a link filter; one comment per 30 seconds per visitor. Rejected comments are never saved.
- **Free limits:** Cloudflare KV allows 1,000 writes a day (each comment or reaction is one write). If the wall ever gets that busy, tell Claude and it will batch reactions.
- **Support box:** links to Ko-fi (`settings/site.json` → `services.kofiUrl`). Remove the link there to hide it.
