import { locales, type Locale } from '../i18n/locales';
import { getCollection, type CollectionEntry } from 'astro:content';

export type Guide = CollectionEntry<'guides'>;
export type GuideLang = Locale;
export const guideLangs: GuideLang[] = [...locales];
/** Folder of the guides in each language, e.g. /ro/ghiduri/ */
const folder: Record<GuideLang, string> = { en: 'guides', ro: 'ghiduri', fr: 'guides', it: 'guide', es: 'guias', de: 'guides', nl: 'gidsen', pl: 'przewodniki', hu: 'utmutatok', ar: 'adilla', ru: 'gidy', bg: 'patevoditeli', sr: 'vodici', el: 'odigoi' };
/** The few labels the guides need */
export const guideText: Record<GuideLang, { all: string; songs: string; more: string }> = {
  en: { all: 'Guides', songs: 'Songs in this guide', more: 'Read next' },
  ro: { all: 'Ghiduri', songs: 'Piesele din acest ghid', more: 'Citește mai departe' },
  fr: { all: 'Guides', songs: 'Les chansons de ce guide', more: 'À lire ensuite' },
  it: { all: 'Guide', songs: 'Le canzoni di questa guida', more: 'Continua a leggere' },
  es: { all: 'Guías', songs: 'Las canciones de esta guía', more: 'Sigue leyendo' },
  de: { all: 'Guides', songs: 'Die Songs in diesem Guide', more: 'Weiterlesen' },
  nl: { all: 'Gidsen', songs: 'De nummers in deze gids', more: 'Lees verder' },
  pl: { all: 'Przewodniki', songs: 'Utwory z tego przewodnika', more: 'Czytaj dalej' },
  hu: { all: 'Útmutatók', songs: 'Az útmutató dalai', more: 'Olvass tovább' },
  ar: { all: 'أدلّة', songs: 'أغاني هذا الدليل', more: 'اقرأ بعد ذلك' },
  ru: { all: 'Путеводители', songs: 'Песни из этого путеводителя', more: 'Читать дальше' },
  bg: { all: 'Пътеводители', songs: 'Песните в този пътеводител', more: 'Прочети още' },
  sr: { all: 'Водичи', songs: 'Песме из овог водича', more: 'Читај даље' },
  el: { all: 'Οδηγοί', songs: 'Τα τραγούδια αυτού του οδηγού', more: 'Διάβασε στη συνέχεια' },
};

export const guideLang = (g: Guide) => {
  const l = g.id.split('/')[0] as GuideLang;
  if (!guideLangs.includes(l)) throw new Error(`Guide "${g.id}" must be in src/content/guides/<language>/`);
  return l;
};
export const guidePath = (g: Guide) => `/${guideLang(g)}/${folder[guideLang(g)]}/${g.data.urlName}/`;
/** Reading order: broadest question first */
const order = ['christian-metal-romania', 'nu-metal-groove-metal', 'doubt-and-faith', 'breaking-cycles'];
const rank = (g: Guide) => (order.indexOf(g.data.key) + 1) || order.length + 1;
export const getGuides = async (lang?: string) => (await getCollection('guides')).filter((g) => !lang || guideLang(g) === lang).sort((a, b) => rank(a) - rank(b));
/** The same guide in every language it exists in */
export const guidePaths = async (key: string) => Object.fromEntries((await getGuides()).filter((g) => g.data.key === key).map((g) => [guideLang(g), guidePath(g)])) as Partial<Record<GuideLang, string>>;
