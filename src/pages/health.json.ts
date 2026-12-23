import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import pkg from '../../package.json';
import { locales } from '../i18n/locales';
import { indexablePages } from '../i18n/routes';
import fs from 'node:fs';
import { slideIndex } from '../lib/slides';
import { EPISODES, comicIndex } from '../lib/comics';
import { textPostIndex } from '../lib/posts';
import reels from '../lib/reels.json';
import { getBand, getGallery, getLinks, getMerch, getReleases, getShows, getVideos } from '../lib/data';

/** /health.json: read by the weekly self-check (worker/health.js) and by an outside uptime monitor. */
export const GET: APIRoute = async () => {
  const [releases, shows, merch, videos, gallery, links, band] = await Promise.all([getReleases(), getShows(), getMerch(), getVideos(), getGallery(), getLinks(), getBand()]);
  // Instagram-ready JPEG versions of the gallery photos (4:5, 1080 px), for the Showrunner bot's Studio posts
  const studioPhotos = await Promise.all(gallery.map(async (g) => ({ url: (await getImage({ src: g.data.image, width: 1080, height: 1350, format: 'jpg', fit: 'cover' })).src, set: g.data.set ?? null, alt: g.data.alt.en })));
  // Songs for the Promoter bot: title, page on the site, and a 4:5 cover ready for Instagram/Facebook/Threads
  const songs = await Promise.all(releases.slice(0, 12).filter((x) => x.data.cover).map(async (x) => ({ title: x.data.title, genre: x.data.genre ?? '', url: `/en/music/${x.id}/`, cover: (await getImage({ src: x.data.cover, width: 1080, height: 1350, format: 'jpg', fit: 'cover' })).src })));
  const indexNowKey = fs.readdirSync('public').find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.replace('.txt', '') ?? null;
  const body = {
    status: 'ok',
    builtAt: new Date().toISOString(),
    version: pkg.version,
    commit: process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? 'local',
    languages: locales.length,
    pages: indexablePages.length * locales.length + 1,
    // External profile links the weekly self-check opens (a handful of requests once a week).
    links: links.map((l) => l.data.url).filter((u): u is string => typeof u === 'string' && u.startsWith('https://')),
    // Profiles already on the site (the scout bot only reports new ones) and the public IndexNow key (herald bot).
    profiles: Object.values(band.profiles ?? {}).filter((u): u is string => typeof u === 'string' && u.startsWith('https://')),
    indexNowKey,
    studioPhotos,
    songs,
    // Designed carousel slides (src/pages/slides): per theme, 2 variants of 4 slides, plus what the slides say
    carousels: slideIndex(),
    // The weekly photo-comic (src/lib/comics.ts): full episodes on /comic/, sneak peeks for socials
    comics: comicIndex(),
    // day of the newest episode: the Supervisor warns when the promised monthly one is late
    comicNewest: EPISODES.map((e) => e.date ?? '').sort().at(-1),
    // Text posts (typographic cards, src/lib/posts.ts) and reels (scripts/tools/make-reels.mjs) for the Promoter
    textPosts: textPostIndex(),
    reels,
    // Latest titles for the weekly marketing planner bot (worker/bots.js)
    latest: { releases: releases.slice(0, 4).map((x) => x.data.title), videos: videos.slice(0, 3).map((x) => x.data.title) },
    // For the show-reminder and anniversary bots
    upcoming: shows.upcoming.slice(0, 5).map((x) => ({ name: x.data.name ?? x.data.venue.name, city: x.data.venue.city, start: x.data.start, status: x.data.status })),
    releaseDates: releases.slice(0, 12).map((x) => ({ title: x.data.title, date: x.data.date })),
    // Installed versions of the site's direct dependencies (updater bot: new versions + known vulnerabilities via OSV)
    deps: (() => {
      try {
        const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
        const direct = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
        return Object.fromEntries(direct.map((n) => [n, lock.packages?.[`node_modules/${n}`]?.version]).filter(([, v]) => v));
      } catch { return {}; }
    })(),
    content: { releases: releases.length, upcomingShows: shows.upcoming.length, pastShows: shows.past.length, products: merch.length, videos: videos.length, photos: gallery.length },
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json' } });
};
