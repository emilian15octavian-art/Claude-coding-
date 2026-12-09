# Maintenance: how the site is checked and published

> **Calm mode (since November 2026).** The previous code-host account was suspended, most likely because of too much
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

## The bot team 🐝 (22 bots + the on-demand copywriter), organised like a beehive

👑 Council and the band set direction · 🛡️ Guards defend · 🔧 Workers maintain · 🔎 Scouts look outside (rarely) · 🌸 Nurses care for the community.

Cloudflare wakes the team **every 8 hours** (02:17, 10:17, 18:17 UTC; the only scheduled job). Each bot has a
**cooldown** and rests until it is due again; every shift has a **budget of 40 requests** (the free plan allows 50) and
bots that do not fit wait for the next shift. Results: admin page → **Bot team** (tap *Run check and bots now* to run
them immediately, at most every 10 minutes).

| Bot | Job | Rests |
|---|---|---|
| 🩺 Doctor | pages, storage, Mr. D.O.M., admin key, Ko-fi reminder | 24 h |
| 🔗 Link keeper | band profile links | 1 week |
| 🔎 Scout | new profiles with the band's name (Apple Music, Deezer, MusicBrainz, Bluesky) | 30 days |
| 📣 Herald | tells search engines (IndexNow) about changed pages | 8 h |
| 🛡️ Guard | re-checks comments with the word filter | 8 h |
| 🕵️ Sweeper | AI safety second opinion on new comments | 8 h |
| 🧹 Janitor | deletes leftover files, old rate-limit rows and old logs; watches the free 1 GB | 24 h |
| 🎓 Examiner | tests Mr. D.O.M. in 3 languages | 1 week |
| 📈 Planner | 7-day social media + SEO plan, adapted to what fans engaged with | 1 week |
| 📊 Analyst | fan wall engagement and weekly comment counts | 24 h |
| 🎟️ Show watcher | reminds you to promote shows in the next 14 days | 24 h |
| 🎂 Anniversary | release birthdays = post ideas | 24 h |
| 🧠 Trainer | questions Mr. D.O.M. could not answer (anonymised) → add to the FAQ | 1 week |
| 🔐 Sentry | live security headers, admin page hidden from search engines | 24 h |
| 🗺️ SEO auditor | sitemap, robots.txt, title ≤ 60 characters, description, social image, hreflang, structured data | 24 h |
| 💾 Backup keeper | weekly copy of the fan wall texts (last 4 kept; download on the admin page) | 1 week |
| 🆙 Updater | newer versions of the main tools + known vulnerabilities in every dependency (OSV) | 1 week |
| 🧿 Sentinel | scans live pages for unknown third-party scripts, frames or forms | 24 h |
| 🏛️ Council | the board (Marketer, Closer, Showrunner, Shepherd, Guardian) + your direction note: the week's 3 moves | 1 week |
| 🤝 Allies scout | like-minded artists (MusicBrainz) for collabs | 1 week |
| 🧪 Tester | every live feature end to end, no outside requests | 24 h |
| 📣 Press desk | 3 ready pitches a week (radio, media/blogs/podcasts, businesses that license music), signed by the band; you send them | 1 week |
| 🪝 Hook Lab | scores the week's hooks (clarity, curiosity, logic) and writes an improved Absolute Hook Rule; on Autopilot it is applied automatically (10 older versions kept, revert on the admin page) | 1 week |
| 🧠 Prompt coach | suggests one improvement to the Playbook each week; you apply it with one tap | 1 week |
| 🐝 Worker bee | does up to 2 writing jobs from the hive queue per shift (left by Claude or the band on the admin page) | 8 h |
| 🎬 Showrunner | prepares tomorrow's Studio post (one of the 51 photos + a Playbook caption with genre bridge, feature spotlight and countdown); Autopilot off = proposal to approve, on = scheduled (max 1/day); steps aside while the Promoter + Composio run the feed | 24 h |
| 📅 Promoter | writes tomorrow's 5 promotion posts (themes rotate: faith, song, site feature, band, community; AI caption checked by `postGuard`, safe template otherwise) and queues them at 08:30, 11:30 (single posts), 16:30, 18:30, 20:30 UTC (never before 10:00 Romania time) (carousels, 4 slides) on every connected account; raw old-school voice, three stacked hooks, loop back to line 1. Switch: admin page → 📅 Autopilot posting | 24 h |
| 📆 Season Planner | keeps a 26-week plan in KV `season-plan` (focus, lean theme, 2 hook formulas, key dates: launch 10 Dec, Christmas, New Year, Orthodox Easter, releases); learns up to 3 new formula templates a week from the most-viewed YouTube videos about hooks (`hook-formulas-learned`); the Promoter follows the current week; the Learner scores formulas. Built-in formulas: 16 of github.com/carlosadcaraujo/viral-hook-formulas (MIT) | 168 h |
| 📓 Notion Reader | reads the band's Notion page "Hive Learning" and up to 5 sub-pages (only that tree) through Composio; a changed page becomes 5 insights in the 🧠 Knowledge (`kb`, `kb-insights`), which every writer bot gets with the Playbook | 24 h |
| 🔭 Trend Scout | searches YouTube's free official Data API (through Composio) and Bluesky's open public search for the week's top Shorts/posts on a rotating metal/meme topic, ranks them by views and keeps 3 hook patterns a day (KV `trend-notes`, never anyone's words); the Promoter adapts them | 24 h |
| 🧠 Learner | reads the real Instagram results (reach, likes, comments, saves, shares) of autopilot posts a day after they go out, scores them, and keeps per-theme/format scores + best hooks in KV `promo-learn`; the Promoter swaps its weakest theme for the strongest and reuses the best hook patterns | 24 h |
| 🩺 Healer | last in every shift: examines every bot that reported a problem. Temporary errors (timeout, quota, rate limit): re-run at the next shift, 2 tries. Connection problems: the Support desk's fix cards. Code crashes: one repair job on the Claude desk. Below standard 3 shifts running: improvement job. Record of patients and healed bots in KV `healer` | every shift |
| 📮 Courier | publishes 1 due Studio post per wake-up (the cron wakes the hive at 02:37 and at the 5 posting slots + 7 min: 37 2,8,11,16,18,20); Instagram, Facebook, Threads and X go through Composio when connected, otherwise the old keys | every wake-up |
| 🧽 Purifier | the weekly cleanse: replied Collaborate messages after 30 days, ended launches, orphan reaction counters, old report history | 1 week |
| ✍️ Copywriter | social captions (EN + RO + hashtags) when you tap *Captions* | on demand |

**Adaptive shifts (so nothing goes bonkers):** a bot that found a problem comes back sooner to check the fix (a third
of its usual rest, never under 8 hours, never for bots that visit other websites); a bot that was calm 3 times in a row
rests up to twice as long; problems run first in each shift, then the most overdue. **Circuit breaker:** a bot that
crashes 3 times in a row pauses itself for 7 days and shows in the red banner. The 40-request budget per shift and the
rules guard never change.

**Hive jobs and the handoff:** Claude (before resting) or the band leaves writing jobs in the hive queue; the Worker
bee completes them shift by shift. After every shift the hive writes a **handoff report** (what needs attention, the
Council's moves, finished jobs) that Claude reads at the start of the next session (Cloudflare KV key `handoff`).

**The Absolute Hook Rule and Knowledge** (admin page): every hook, caption, on-screen text and description follows the
versioned Hook Rule. Paste video transcripts (free: tactiq.io/tools/youtube-transcript or YouTube → Show transcript)
into Knowledge; the AI extracts techniques that travel with the Playbook to every writer bot.

**The Playbook** (admin page): one living set of writing rules that every writer bot follows (captions, plans,
pitches, thank-yous, e-mails, the Council). Edit it freely; the Prompt coach proposes one improvement a week.

**Growth, the honest way:** the Planner rotates a **genre bridge** (Christian rock, metalcore, alt-metal, worship rock,
gothic, Romanian rock, industrial, emo) and a **feature spotlight** each week. The admin **Profile kit** has copy-paste
bios and a checklist of free platforms to join by hand.

**🎧 Listeners & 🎯 Opportunities** (admin page → 🎯 Opportunities): every week the Playlist scout (Deezer), DJ scout
(Mixcloud) and Social scout (Bluesky open calls) collect leads through free public APIs, never Spotify. The Contact finder
reads only an outlet's own contact page for an address it published for submissions, and respects robots.txt. Every day
the Opportunity desk writes up to 3 ready mails, remote funding first, plus one polite follow-up 10 days after you pitch.
You send each with one tap on 📧. There are 8 mail templates and a 🤝 Closer kit (a CLOSER call/DM script) for any lead.
Cold mail always comes from a human: EU anti-spam law. No AI voice calls and no tricks to get past spam or AI filters.

**What the bots never do:** change the code, post on social networks, contact anyone, create accounts, or pretend to be fans (fake fans and
automatic sign-ups break every platform's rules and EU consumer law). They report; you (or Claude,
when you say "apply the bots' suggestions") decide. That is what keeps every account safe.

## Security layers

Static pages behind Cloudflare's network (free DDoS protection) · strict Content-Security-Policy and security headers ·
admin key checked in constant time, **10 wrong keys in an hour lock that visitor out** · rate limits on comments,
reactions, the Collaborate form and Mr. D.O.M. · word filter + AI safety model on comments · uploads must really be
MP4/MOV/WebM/JPEG · reel links built server-side from an allowlist · Ko-fi webhook verified by token · no e-mails from
Ko-fi stored · weekly dependency vulnerability check (Updater) · daily scan for injected third-party code (Sentinel) ·
daily end-to-end feature test (Tester) · every deploy blocked unless all checks and simulations pass.

## ✝️ Cross 316 Studio (admin page)

The band's own publisher for its Facebook Page and Instagram, through Meta's official Graph API with the Page key in
the Cloudflare secret `META_PAGE_TOKEN`. Write the post (or ✍️ captions), pick a photo/video from the site or a https
link, choose Facebook and/or Instagram and a time. Facebook is scheduled natively at the exact time; Instagram goes out
with the Courier at the first hive shift after the time. Only posts the band queued are published (rules guard: only
`worker/meta.js` may call Meta). If the Page key stops working, create a new one (Graph API Explorer → me/accounts).

More channels, each switched on by its Cloudflare secrets (the Courier publishes at the next shift):
- **Bluesky**: `BSKY_HANDLE` + `BSKY_APP_PASSWORD` (an app password).
- **Threads**: `THREADS_TOKEN` (from the Threads use case in the Meta app). It refreshes itself every 30 days.
- **Telegram**: `TELEGRAM_BOT_TOKEN` (from @BotFather; the bot must be a channel admin) + `TELEGRAM_CHAT` (@channel).
- **Discord**: `DISCORD_WEBHOOK` (channel → Integrations → Webhooks).

## Capacity (many visitors at once)

- Pages, photos, fonts and the offline app are static files on Cloudflare's network: **free, unlimited bandwidth and
  visits**, unaffected by traffic spikes.
- Fan wall: the post list is cached in memory for 20 s per Cloudflare server and in browsers for 15 s, so many visitors
  cost a handful of storage reads (tested: 50 visits → 2 reads). Reactions and rate limits use the free **D1 database**
  (100,000 writes/day); if a daily free quota is ever used up, fans see a friendly "busy" message and pages keep working.
- Mr. D.O.M.: one question every 3 seconds per visitor; when the free AI allowance is used up he answers from the FAQ.
- Note: the Cache API does nothing on `workers.dev` addresses; with a custom domain the site could also cache at the edge.

**Rules that keep the accounts safe** (enforced by `npm run check:rules`, which also runs in Cloudflare's deploy gate):
one schedule, at most every 8 hours; at most 40 requests per shift; bots that visit other websites rest at least a week
(except the IndexNow herald); no automatic commits or social posting; no CI pipelines on any code host.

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
| 3d | **Live features (simulated)** | Every worker feature end to end against simulated Cloudflare: fan wall, reels, video upload and streaming, Ko-fi founders, launch, milestones, Collaborate, share pages, weather, QR, Mr. D.O.M., a full bot shift; plus attacks (spam, fake files, wrong Ko-fi token, password guessing). Also runs in the deploy gate | `npm run check:worker` |
| 3e | **Platform rules** | One schedule, request budget, bot limits, no CI or auto-posting | `npm run check:rules` |
| 4 | **HTML** | Every page is valid HTML | `npm run check:html` |
| 5 | **Links** | No broken internal link, anchor or image in any language | `npm run check:links` |
| 6 | **Structured data** | Every JSON-LD block parses, uses real Schema.org types and has the fields Google needs for the band, events and products; the band is one entity in all languages | `npm run check:jsonld` |
| 7 | **hreflang** | Every page lists all 8 languages + x-default, each pointing to a real page that links back; canonical URLs; the sitemap matches | `npm run check:hreflang` |
| 8 | **Accessibility** | axe-core WCAG 2.2 AA tests on key pages in English, Arabic (right-to-left), Russian and Greek, at phone and desktop width, dark and light mode; no sideways scrolling; touch targets at least 44×44 px | `npm run check:a11y` |
| 3b | **Spelling** | Every visible word on every page in all 8 languages (cspell dictionaries). Band words and names are in `src/content/i18n/spelling-allowed.txt`: add a word there if it is spelled right on purpose | `npm run check:spelling` |
| 8b | **Interactive parts** | Menu, language suggestion, theme toggle, click-to-load videos, lightbox keys (also mirrored in Arabic), 404 language; and **no request to another website before the visitor clicks** (GDPR) | `npm run check:interactive` |
| 9 | **Lighthouse** | Mobile scores ≥ 95 in Performance, Accessibility, Best Practices and SEO; LCP < 2.5 s, CLS < 0.1; budgets: JS ≤ 30 KB, CSS ≤ 40 KB, fonts ≤ 185 KB, images ≤ 400 KB, page ≤ 700 KB, zero third-party requests | `npm run check:lighthouse` |
| 10 | **Security** | No high/critical vulnerable dependencies, the `_headers` file has HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy and frame protection, security.txt is valid, no secret keys in the files | `npm run check:security` |

Reports are written to the `reports/` folder.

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

**SSL certificate expires soon**
Cloudflare renews `pages.dev` certificates automatically. If this appears for more than a week, contact Cloudflare support (free plan has community support).

## Things to remember

- **Every year:** update `Expires:` in `public/.well-known/security.txt` (the security check warns 30 days before). Review the legal pages and the `updated:` dates.
- **Mr. D.O.M. (the chat 🐒)** runs on Cloudflare Workers AI's free daily allowance. If it is used up, he answers from a built-in FAQ until midnight UTC. The free plan never bills. He reads `/dom/<language>.txt`, which is rebuilt from your content files on every deploy (pages, songs, videos, shows and the FAQ), so he learns new songs, shows and FAQ answers automatically. When he does not know something he says so and offers the visitor a pre-filled contact form, so the question reaches you; add the answer to the FAQ and he knows it from then on.

## Optional: status page and faster uptime alerts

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

## 𝕏 X (Twitter), direct (no Composio)

X's login through Composio loops on phones, so the hive posts to X itself (`worker/x.js`, OAuth 1.0a request signing,
free X API plan, text + site link). Setup once: developer.x.com → your app → User authentication settings: **Read and
write** → Keys and tokens: copy **API Key**, **API Key Secret**, then generate **Access Token** and **Access Token Secret**
(after setting Read and write). Admin page → 🔑 Keys box → "𝕏 X (Twitter)" → paste all 4 together in that order → Test
and save (it answers with the account name). The Promoter and Courier pick X up automatically.

## 🔌 Composio (social connections, autopilot posting)
- One key, either kind, pasted in the admin page's 🔑 box ("Composio"): a `ck_` Composio Connect consumer key (Connect →
  Settings → Sessions & API Key; used through `https://connect.composio.dev/mcp`, header `x-consumer-api-key`) or an `ak_`
  project key (REST v3.1, header `x-api-key`). Connect mode was verified live with the band's key on 19 Nov 2026. Never in chat or code. Connect each app once in Composio (the admin panel links to each one).
- Code: `worker/composio.js` (REST v3.1 `tools/execute`), used by the Courier (`worker/meta.js`) and the Promoter
  (`worker/bots.js`). Tool names were checked against Composio's catalogue in Nov 2026; if Composio renames a tool the
  Courier marks that platform's post failed after 3 tries and the Support desk shows it.
- Not yet: TikTok (unaudited apps can only post privately) and YouTube Shorts (need the video uploaded into Composio's
  storage first). Bluesky, Telegram and Discord keep their own keys.
- Kill switch: admin page → 📅 Autopilot posting → untick "Autopilot on" (KV `promo`). Queued posts can be removed there.

## 🎨 Content generators (all free, open source)

**How many posts:** 4–6 a day, decided from real results (the 🧠 Learner scores every post from Instagram insights;
the 📆 Season Planner writes the same rule into each week of the 26-week plan). 5 until 10 posts are scored; then 6 when
one format beats the average by 15%+ (a 6th "flex" post in that format, going out with the 18:30 post because the hive
wakes 6 times a day), 4 when a format scores under 60% of the average (its everyday slot is dropped; THE WHYS, the comic
and reels never are). Formats also rotate by results: weakest theme swapped for the strongest, proven hook formulas reused,
fresh ones tested every 3rd week.


What the 📅 Promoter posts each day, and what makes it:

| Format | Made by | When it posts |
|---|---|---|
| Photo post | band photos (`health.json` → `studioPhotos`) | 10:30 Romania time |
| **Text post** | typographic cards, `src/lib/posts.ts` → `/posts/<id>.jpg` (satori + resvg + sharp at build time) | 13:30 every day |
| Carousel | `src/lib/slides.ts` → `/slides/…jpg` (same pipeline) | 18:30, 20:30, 22:30 |
| **THE WHYS** (education) | `src/lib/slides.ts`, themes `why…` | Monday and Wednesday 18:30 |
| Comic sneak peek | `src/lib/comics.ts` → `/comics/…jpg` | Friday 18:30 |
| **Reel** | `scripts/tools/make-reels.mjs` (ffmpeg): slides and comic peeks → 9:16 MP4 in `public/reels/`, index in `src/lib/reels.json` | Tuesday and Thursday 22:30 |
| **Song clips** | `scripts/tools/make-clips.mjs`: the band's 4 official videos → 4 story reels + 1 compilation (`public/reels/song-*.mp4`) | Tuesday and Thursday 22:30, with the other reels |
| Clips from long videos | `public/tools/clipper/` (browser, ffmpeg.wasm) · `.claude/skills/video-cut` (auto-editor, PySceneDetect) | by hand |

- **New text post:** add an entry to `TEXT_POSTS` (true facts or Bible verses only), then build and look at `/posts/<id>.jpg`.
- **New or updated reels** (after changing slides or adding a comic episode): `npm run build && node scripts/tools/make-reels.mjs`
  (add `--force` to remake existing reels; `--audio song.mp3 --at 42` lays a band song under them). Commit `public/reels/`
  and `src/lib/reels.json`. Reels go out with a silent track unless a song is given. Instagram lets you add audio in the app.
- **Song clips from the music videos** (internal tools only):
  1. *Enhance once* (keep the masters, never re-enhance): for each video
     `ffmpeg -i in.mp4 -vf "deblock=filter=weak:block=4,hqdn3d=1.5:1.2:3:3,scale=-2:1080:flags=lanczos,cas=strength=0.45,eq=saturation=1.05" -c:v libx264 -preset medium -crf 17 -c:a copy <id>.mp4`
     (`filter=strong` for a heavily compressed upload). Masters are large (30–95 MB): keep them outside git (your drive).
  2. `node scripts/tools/make-clips.mjs --masters <dir>` (`--only <id>`, `--force`). It reuses the Clipper's moment
     scoring (cuts ON the hit) and lo-fi look, the approved sound bank (riser into the drop, #300 boom on it, swooshes on
     punch-ins, pop on the end card), hook lines in the file (true and in good taste; Gray Gats Be stays serious), and
     levels the band's song to -14 LUFS. Commit `public/reels/song-*` and `src/lib/reels.json`.
- **Clipper (`/tools/clipper/`) for the band by hand:** "Look: Lo-fi camcorder" (grain, scanlines, colour fringe: the
  low-quality trend, which also hides compression), and word-by-word captions with the timestamped Whisper base model on
  WebGPU (falls back to the small model on phones without it).
- **👂 Listener (machine listening, before a new sound or reel goes out):**
  `python3 -m venv .venv && .venv/bin/pip install onnxruntime transformers faster-whisper librosa pyloudnorm soundfile huggingface_hub`
  then `HF_HUB_DISABLE_XET=1 .venv/bin/python scripts/tools/listen.py bank reels` → `reports/listen.md`. It names what is
  in every bank sound (AudioSet tagger, 527 classes) and checks it matches its name, writes down any words (Whisper), and
  checks each reel's loudness (-16.5 to -12.5 LUFS), peaks and that song clips have their song. It caught a "crickets"
  that was a bang and a "boing" that was a burp (replaced). A person still listens once on a phone.
- **🎞️ motlab** ([staryone/motlab](https://github.com/staryone/motlab), MIT): video as code. Each scene is a canvas page
  (`renderAt(t)`), rendered to MP4 in headless Chrome with WebCodecs, music mixed in; skills in `.claude/skills/motlab` and
  `motlab-assets` (Claude writes the scenes from a brief). Band projects live in `video/<name>/` (portrait 1080x1920,
  band colours, Nunito, lo-fi grain: see `video/launch-teaser/scenes/lib.js`). Render in a Claude session (motlab needs
  Node 24): `git clone --depth 1 https://github.com/staryone/motlab ~/motlab && cd ~/motlab && npm ci --engine-strict=false`
  then `npx -y -p node@24 node bin/motlab.js render <repo>/video/<name> --scale 1`; compress the result into
  `public/reels/` (`ffmpeg -crf 23`, files must stay under 25 MB) and add it to `src/lib/reels.json`.
- **Toolbox for editing by hand** (free; checked 20 Nov 2026, linked on the Clipper page):
  [OpenCut](https://github.com/OpenCut-app/OpenCut) (MIT, open-source CapCut-style timeline in the browser; being rewritten,
  so use it, don't build on it) · [OpenReel](https://github.com/Augani/openreel-video) (same idea, fully in the browser).
  Talking clips (interviews, livestreams; they rank moments by the spoken words, so they don't suit songs, where our
  Clipper's music scoring wins): [OpenShorts](https://openalternative.co/openshorts), [ClippedAI](https://shaarav4795.github.io/ClippedAI) (clipsai),
  [OpenClip](https://github.com/aionixos/openclip). Trending sounds (no open-source source exists): Instagram's Edits app,
  TikTok Commercial Music Library. Canva (connected through Composio, free plan: AI designs and imports; template autofill
  needs Pro). Not adopted: self-hosted Canva clones (our build-time cards already fill templates).
- **Optional bigger tools** (checked Nov 2026; run them in a Claude session or on a computer, never in the Cloudflare build):
  [Revideo](https://github.com/redotvideo/revideo) (MIT, code-made videos with animated text, a Motion Canvas fork),
  [captacity](https://github.com/unconv/captacity) or [AI Video Captions](https://github.com/nicolaigaina/ai-video-captions)
  (MIT, Whisper word-by-word burned-in captions for talking clips),
  [OpenShorts](https://github.com/mutonby/openshorts) (MIT, long video → shorts),
  [Open Carrusel](https://github.com/Hainrixz/open-carrusel) (MIT, chat-designed carousels).
  Read each repo's LICENSE before adding code from it. Remotion (in `.claude/skills`) is free for teams of up to 3 people only.

## 🔀 Mesh webhooks (GitLab + Codeberg → worker, no code-host CI)
`worker/mesh.js`: the 🔀 meshWatch bot (8 h, 3 requests) compares live `/version.json`, Codeberg `main` and GitLab
`main` and files a desk alert when live ≠ main or the mirror lags for more than 40 min. Push webhooks record each push
to `main` and file the post-deploy check (Merge watcher + live audit) once that commit is live. Status (admin key):
`GET /api/mesh/status`. Without the secrets below, webhooks answer 503 "not configured" and GitLab shows
"not configured" (never an outage). Make each secret a long random string; never write the values into a file or chat.
1. Cloudflare dashboard → Workers & Pages → the worker → Settings → Variables and Secrets → Add, type **Secret**:
   `MESH_GITLAB_TOKEN` (webhook secret for GitLab), `MESH_CODEBERG_SECRET` (webhook secret for Codeberg) and,
   optionally, `MESH_GITLAB_READ_TOKEN` (GitLab project access token, role Reporter, scope `read_api` only: lets the
   bot read the private project's `main`). Deploy.
2. GitLab project → Settings → Webhooks → Add new webhook: URL
   `https://claude-coding.bleedingdebts316.workers.dev/api/mesh/hook/gitlab`, Secret token = the `MESH_GITLAB_TOKEN`
   value, trigger **Push events**, branch filter `main`, SSL verification on → Add, then "Test → Push events" (expect 200).
3. Codeberg repo → Settings → Webhooks → Add webhook → Forgejo: target URL
   `https://claude-coding.bleedingdebts316.workers.dev/api/mesh/hook/codeberg`, method POST, content type
   `application/json`, Secret = the `MESH_CODEBERG_SECRET` value, trigger **Push events**, branch filter `main`,
   Active → Add, then "Test delivery" (expect 200 or 202).
A redelivered event answers 409 (replay guard, 24 h); a wrong secret answers 401.

## 🧰 Maintenance round (by hand)
- `npm run build && npm run maintain`: dependency review (npm audit fails on high/critical; outdated packages are
  listed, majors marked "needs approval"), external + ticket links, and a live smoke test of 9 key routes
  (`SMOKE=0` skips it). Read-only; writes `reports/maintenance.md`.
- There is deliberately no CI on GitLab/Codeberg (`npm run check:rules` forbids it): the deploy gate is Cloudflare's
  build (`npm run check:deploy`) and live monitoring is the hive. Dependency updates are made by a person on a branch
  and go through `npm run check`.
