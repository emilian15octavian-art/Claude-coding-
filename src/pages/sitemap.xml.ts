import type { APIRoute } from 'astro';
import { locales } from '../i18n/locales';
import { indexablePages, path } from '../i18n/routes';
import { execSync } from 'node:child_process';
import { getReleases } from '../lib/data';
import { getGuides, guideLangs, guidePath, guidePaths } from '../lib/guides';

/** sitemap.xml with hreflang alternates (all 8 languages + x-default) for every page. */
export const GET: APIRoute = async ({ site }) => {
  const base = site!.toString().replace(/\/$/, '');
  // lastmod = the day the site's content or code last really changed (from git), not simply "today":
  // search engines trust lastmod only when it moves with real changes. Falls back to today without git.
  let today = new Date().toISOString().slice(0, 10);
  try { today = execSync('git log -1 --format=%cs -- src', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || today; } catch {}
  const alt = (key: (typeof indexablePages)[number]) =>
    locales.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${base}${path(key, l)}"/>`).join('\n') +
    `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${base}${key === 'home' ? '/' : path(key, 'en')}"/>`;
  const urls = [
    `  <url>\n    <loc>${base}/</loc>\n    <lastmod>${today}</lastmod>\n${alt('home')}\n  </url>`,
    ...indexablePages.flatMap((key) => locales.map((l) => `  <url>\n    <loc>${base}${path(key, l)}</loc>\n    <lastmod>${today}</lastmod>\n${alt(key)}\n  </url>`)),
  ];
  const releases = await getReleases();
  for (const r of releases) {
    const alts = locales.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${base}${path('music', l)}${r.id}/"/>`).join('\n') +
      `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${base}${path('music', 'en')}${r.id}/"/>`;
    for (const l of locales) urls.push(`  <url>\n    <loc>${base}${path('music', l)}${r.id}/</loc>\n    <lastmod>${r.data.date}</lastmod>\n${alts}\n  </url>`);
  }
  // Guides exist in English and Romanian only: they list just the languages they have
  for (const g of await getGuides()) {
    const paths = await guidePaths(g.data.key);
    const alts = [...guideLangs.filter((l) => paths[l]).map((l) => [l, paths[l]]), ['x-default', paths.en]].map(([l, p]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${base}${p}"/>`).join('\n');
    urls.push(`  <url>\n    <loc>${base}${guidePath(g)}</loc>\n    <lastmod>${today}</lastmod>\n${alts}\n  </url>`);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
