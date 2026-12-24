# Obscura: a small headless browser in Rust (DIP's link, 24 Dec 2026)
https://github.com/h4ckf0r0day/obscura · Apache-2.0 · about 43,000 stars · tested version 0.2.9 (`get.sh` checks the file against its published checksum).

**Use it for:** reading public pages that need JavaScript, as text or markdown, when the network allows the host:
`obscura fetch --obey-robots <url> --dump markdown`.

**Do not use it for:** testing or photographing our site. Chromium + Playwright stays.

| Side by side on our own pages, 24 Dec | Chromium | Obscura 0.2.9 |
|---|---|---|
| Titles and button/link counts, 5 pages (English, Arabic, games) | right | the same |
| Time per page, new browser each time | 0.2-0.8 s | 0.6-1.2 s |
| Memory | not measured | 77 MB at most |
| Picture of the About page | right | wrong: draws our closed menu as open and hides the page |

**Rules:** standard build only, never the `-stealth` one: hiding who we are, getting round blocks or limits, or logging in as someone is not how this band works. No proxies. No passwords or cookies in it. If a site says no, we stop.
**Safety:** scanner's one warning was a family emoji in a test of theirs; it blocks private addresses by default. The 278,000 lines of code were not read line by line, so it runs only in the cloud container, without secrets.
