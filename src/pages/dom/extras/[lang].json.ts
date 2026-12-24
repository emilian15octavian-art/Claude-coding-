/** What Mr. D.O.M.'s window needs only once it is open: page names for links, song excerpts, his lines. /dom/extras/ro.json */
import type { APIRoute } from 'astro';
import { locales, type Locale } from '../../../i18n/locales';
import { path, type PageKey } from '../../../i18n/routes';
import { t } from '../../../i18n/t';
import { getReleases } from '../../../lib/data';
import film from '../../../data/film.json';

const KEYS: PageKey[] = ['home', 'music', 'videos', 'news', 'shows', 'shop', 'about', 'gallery', 'press', 'newsletter', 'contact', 'collab', 'links'];
const SAY = ['play', 'quiz', 'gif', 'heard', 'ask', 'right', 'wrong', 'next', 'all', 'some', 'smile'] as const;
export const getStaticPaths = () => locales.map((lang) => ({ params: { lang } }));
export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale, pages: Record<string, string> = {}, releases = await getReleases();
  for (const l of locales) for (const k of KEYS) pages[path(k, l)] = t(lang, `pages.${k}.nav`);
  for (const r of releases) for (const l of locales) pages[`${path('music', l)}${r.id}/`] = `♪ ${r.data.title}`;
  const songs = releases.filter((r) => r.id in film).map((r) => { const f = film[r.id as keyof typeof film]; return { id: r.id, title: r.data.title, href: `${path('music', lang)}${r.id}/`, seconds: f.seconds, lines: f.lines }; });
  const say = { ...Object.fromEntries(SAY.map((k) => [k, t(lang, `dom.fun.${k}`)])), stop: t(lang, 'chron.stop'), whole: t(lang, 'chron.whole') };
  return new Response(JSON.stringify({ pages, songs, say }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
