# www → apex redirect (Cloudflare Worker `bd316-www-redirect`)

`www.bleedingdebts316.com` is a Workers Custom Domain on this tiny Worker; it answers every request with a
301 to the same path and query on `https://bleedingdebts316.com` (Google's recommended canonical setup).
The main site Worker (`claude-coding`) keeps `bleedingdebts316.com` and workers.dev; neither is touched.

Set up 25 Dec 2026 via the Cloudflare API (DIP approved the www redirect). A dashboard Redirect Rule did not fire.

Rebuild: upload `index.js` as module Worker `bd316-www-redirect` (PUT /accounts/{id}/workers/scripts/bd316-www-redirect),
then PUT /accounts/{id}/workers/domains {hostname: www.bleedingdebts316.com, service: bd316-www-redirect}.
Undo: point the www custom domain back to service `claude-coding` (same call); heal.js then forwards www in the browser.
Check: `curl -sI https://www.bleedingdebts316.com/en/` → 301, location https://bleedingdebts316.com/en/
