---
name: search-safety
description: Keep bleedingdebts316.com findable and in good standing with Google. Use for Search Console (verify, sitemap, indexing, manual actions, security issues), www/apex redirects, canonical or robots changes, SEO work, AI-content or auto-posting changes, and any drop in search traffic. Runs automatically in the daily autopilot (step 0b).
---
# Search safety (DIP 25 Dec 2026: "always" check, never break a Google rule)

The only protection from bans is obeying Google's published rules. Never use tricks (cloaking, doorway pages,
fake reviews, link schemes, mass AI pages, keyword stuffing). Sources: developers.google.com/search only.

## Daily (autopilot step 0b) — Composio `google_search_console` (DIP's login, session via COMPOSIO_SEARCH_TOOLS)
1. `GOOGLE_SEARCH_CONSOLE_GET_SITE` site_url `https://bleedingdebts316.com/`.
   - `siteUnverifiedUser`: remind DIP in one line to open search.google.com/search-console, pick the property,
     HTML file method, Verify. The file `google853763245a87759b.html` is live (served for every host by the
     worker VERIFY map). Verification by API needs the siteverification scope, which Composio's managed app lacks:
     don't retry it.
   - `siteOwner`: continue.
2. `LIST_SITEMAPS`; if `https://bleedingdebts316.com/sitemap.xml` is missing, `SUBMIT_SITEMAP`. Report errors/warnings.
3. `INSPECT_URL` for /en/, /ro/, /en/music/: report verdict FAIL, "excluded", or "not indexed" older than 7 days.
4. Anything wrong: find the site-side cause, fix on the work branch with a test, `npm run check:search-rules`.

## Before shipping SEO, page, redirect, structured-data or posting changes
- `npm run check:search-rules` (in the full check): one canonical on the apex, no meta refresh, no bot sniffing,
  no review stars, no keyword stuffing, robots + sitemap honest.
- `npm run doctor`: live Googlebot vs phone parity (same status, canonical, no noindex header).
- Nontrivial change: run the `search-guard` agent (read-only review against the spam policies).

## Hosts
- Apex `bleedingdebts316.com` = Worker `claude-coding`. `www` = Worker `bd316-www-redirect` (301, `infra/www-redirect/`).
  Check: `curl -sI https://www.bleedingdebts316.com/en/` → 301 to the apex.
- workers.dev stays on for admin/API (DIP: "Don't turn it off"); its pages canonicalise to the apex and heal.js
  forwards browsers. Never 301 workers.dev /admin/ or /api/.
- The Cloudflare key here can upload Workers and attach custom domains, not edit zone rules or DNS.

## Never
- Submit fake URLs, ping indexing APIs for pages that aren't job postings/livestreams, buy links, or publish
  AI posts in bulk without a person's review. AI visuals stay labelled.
