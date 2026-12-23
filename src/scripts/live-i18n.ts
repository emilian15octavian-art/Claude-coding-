/**
 * Texts the band writes on the admin page (posts, milestones, launch title) reach the page in the language they were
 * written in. This shows each one in the visitor's language only: src/content/live-i18n/<lang>.json holds a careful
 * translation, matched to the exact original. If the band edits a text, the match fails and the new original is shown
 * until it is translated again: never an outdated translation. List what is missing: npm run live:missing
 */
type Dict = Record<string, string>;
const cache = new Map<string, Promise<Dict>>();
const load = (lang: string) => {
  if (!cache.has(lang)) cache.set(lang, fetch(`/live-i18n/${lang}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return cache.get(lang)!;
};
/** Returns a function that gives a text in the page's language, or the original when there is no translation yet. */
export const liveText = async (lang: string) => {
  const dict = await load(lang);
  return (s: string) => (s ? dict[s] ?? s : s);
};
