// Check: Google Search rules (Search Essentials + spam policies), so the site never earns a manual action,
// a ranking demotion or a "shadow ban" from search. Read on the built site (dist/), zero network:
//   - one canonical per page, always on https://bleedingdebts316.com (www and workers.dev copies consolidate there)
//   - no meta refresh and no script that treats search bots differently from people (cloaking, sneaky redirects)
//   - robots.txt lets Googlebot in and names the sitemap on the main address; the sitemap lists only indexable,
//     canonical pages on that address
//   - no review stars or ratings in structured data (fake review markup is a spam-policy violation)
//   - no keyword stuffing in titles and descriptions
// Rules: https://developers.google.com/search/docs/essentials/spam-policies
import fs from 'node:fs';
import path from 'node:path';
import { htmlFiles, requireDist, result, urlOf, dist, root, walk } from './lib.mjs';

const SITE = 'https://bleedingdebts316.com';
const r = result('search-rules', 'Google Search rules: canonical, no cloaking, honest structured data');
requireDist(r);

const isPrivate = (html) => /<meta name="robots" content="noindex/.test(html);
const indexable = new Set();
for (const f of htmlFiles()) {
  const page = urlOf(f);
  const html = fs.readFileSync(f, 'utf8');
  if (/<meta[^>]+http-equiv=["']?refresh/i.test(html)) r.error(`${page}: <meta http-equiv="refresh"> redirect`, 'Google treats timed refresh redirects as sneaky; link to the page or let the server redirect with 301.');
  if (isPrivate(html) || /404|500/.test(page)) continue;
  indexable.add(page);
  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
  if (canon.length !== 1) r.error(`${page}: ${canon.length} canonical links`, 'Every public page needs exactly one <link rel="canonical"> (src/layouts/Base.astro).');
  else if (!canon[0].startsWith(SITE + '/')) r.error(`${page}: canonical points to ${canon[0]}`, `Canonicals must use ${SITE}, never www or workers.dev.`);
  const title = (html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '';
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) ?? [])[1] ?? '';
  for (const [what, text] of [['title', title], ['description', desc]]) {
    const words = text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
    const counts = words.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map());
    const top = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 4) r.error(`${page}: the ${what} repeats "${top[0]}" ${top[1]} times`, 'Keyword stuffing is a spam policy; write it for people.');
  }
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    if (/"aggregateRating"|"@type":"(Review|AggregateRating)"/.test(m[1])) r.error(`${page}: review or rating markup in JSON-LD`, 'Self-made stars or reviews break Google\'s review snippet rules; remove them.');
  }
}

// Cloaking guard: shipped scripts must not branch on search bots' user agents.
const botSniff = /(navigator\.userAgent|user-agent)[^;\n]{0,120}(googlebot|bingbot|crawler|spider|lighthouse|headlesschrome)/i;
for (const f of walk(dist).filter((x) => /\.(m?js|html)$/.test(x))) {
  const s = fs.readFileSync(f, 'utf8');
  if (botSniff.test(s)) r.error(`${'/' + path.relative(dist, f)}: a script checks for search bots in the user agent`, 'Show bots and people the same page; Google calls the difference cloaking.');
}
const workerBot = walk(path.join(root, 'worker')).filter((x) => x.endsWith('.js')).filter((x) => /user-agent[^\n]{0,160}(googlebot|bingbot)/i.test(fs.readFileSync(x, 'utf8')));
for (const f of workerBot) r.error(`${path.relative(root, f)}: the worker answers search bots differently`, 'Same response for bots and people (cloaking).');

// robots.txt and sitemap
const robots = fs.existsSync(path.join(dist, 'robots.txt')) ? fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8') : '';
if (!robots) r.error('robots.txt is missing');
else {
  const groups = robots.split(/\n(?=User-agent:)/i);
  for (const g of groups) if (/User-agent:\s*(Googlebot|\*)\s*$/im.test(g) && /^Disallow:\s*\/\s*$/im.test(g)) r.error('robots.txt blocks the whole site for Googlebot', 'Only private paths (/api/, /admin/) may be disallowed.');
  if (!new RegExp(`^Sitemap:\\s*${SITE}/`, 'im').test(robots)) r.error('robots.txt does not name the sitemap on the main address', `Add "Sitemap: ${SITE}/sitemap.xml".`);
}
const smFiles = walk(dist).filter((x) => /sitemap[^/]*\.xml$/.test(x));
if (!smFiles.length) r.error('No sitemap XML in the build');
let locs = 0;
for (const f of smFiles) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const u = m[1];
    if (/sitemap[^/]*\.xml$/.test(u)) continue;
    locs++;
    if (!u.startsWith(SITE + '/')) { r.error(`sitemap lists ${u}`, `Only ${SITE} URLs belong in the sitemap.`); continue; }
    const p = decodeURI(u.slice(SITE.length));
    if (!indexable.has(p) && !/\.(xml|txt|pdf|zip|mp3|mp4)$/.test(p)) r.error(`sitemap lists ${p}, which is noindex, missing or not a page`, 'The sitemap may only list public pages.');
  }
}
r.note(`${indexable.size} indexable pages, ${locs} sitemap URLs checked`);
r.finish();
