import { getCollection, type CollectionEntry } from 'astro:content';

export type Guide = CollectionEntry<'guides'>;
export type GuideLang = 'en' | 'ro';
export const guideLangs: GuideLang[] = ['en', 'ro'];
/** Folder of the guides in each language, e.g. /ro/ghiduri/ */
const folder: Record<GuideLang, string> = { en: 'guides', ro: 'ghiduri' };
/** The few labels the guides need, only in the languages they exist in */
export const guideText = {
  en: { all: 'Guides', songs: 'Songs in this guide', more: 'Read next' },
  ro: { all: 'Ghiduri', songs: 'Piesele din acest ghid', more: 'Citește mai departe' },
} as const;

export const guideLang = (g: Guide) => {
  const l = g.id.split('/')[0] as GuideLang;
  if (!guideLangs.includes(l)) throw new Error(`Guide "${g.id}" must be in src/content/guides/en or /ro`);
  return l;
};
export const guidePath = (g: Guide) => `/${guideLang(g)}/${folder[guideLang(g)]}/${g.data.urlName}/`;
/** Reading order: broadest question first */
const order = ['christian-metal-romania', 'nu-metal-groove-metal', 'doubt-and-faith', 'breaking-cycles'];
const rank = (g: Guide) => (order.indexOf(g.data.key) + 1) || order.length + 1;
export const getGuides = async (lang?: string) => (await getCollection('guides')).filter((g) => !lang || guideLang(g) === lang).sort((a, b) => rank(a) - rank(b));
/** The same guide in every language it exists in */
export const guidePaths = async (key: string) => Object.fromEntries((await getGuides()).filter((g) => g.data.key === key).map((g) => [guideLang(g), guidePath(g)])) as Partial<Record<GuideLang, string>>;
