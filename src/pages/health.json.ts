import type { APIRoute } from 'astro';
import pkg from '../../package.json';
import { locales } from '../i18n/locales';
import { indexablePages } from '../i18n/routes';
import { getGallery, getLinks, getMerch, getReleases, getShows, getVideos } from '../lib/data';

/** /health.json: read by the weekly self-check (worker/health.js) and by an outside uptime monitor. */
export const GET: APIRoute = async () => {
  const [releases, shows, merch, videos, gallery, links] = await Promise.all([getReleases(), getShows(), getMerch(), getVideos(), getGallery(), getLinks()]);
  const body = {
    status: 'ok',
    builtAt: new Date().toISOString(),
    version: pkg.version,
    commit: process.env.WORKERS_CI_COMMIT_SHA ?? process.env.GITHUB_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? 'local',
    languages: locales.length,
    pages: indexablePages.length * locales.length + 1,
    // External profile links the weekly self-check opens (a handful of requests once a week).
    links: links.map((l) => l.data.url).filter((u): u is string => typeof u === 'string' && u.startsWith('https://')),
    content: { releases: releases.length, upcomingShows: shows.upcoming.length, pastShows: shows.past.length, products: merch.length, videos: videos.length, photos: gallery.length },
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json' } });
};
