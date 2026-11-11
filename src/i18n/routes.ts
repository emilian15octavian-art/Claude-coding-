import { locales, type Locale } from './locales';

// Every page of the site, with its translated URL slug per language.
// Slugs use Latin letters only so links stay readable when shared.
export const pageKeys = [
  'home', 'music', 'videos', 'news', 'shows', 'shop', 'about', 'gallery', 'press', 'newsletter', 'contact', 'collab', 'links',
  'faq', 'accessibility', 'privacy', 'cookies', 'terms', 'shipping', 'notFound',
] as const;
export type PageKey = (typeof pageKeys)[number];

export const slugs: Record<PageKey, Record<Locale, string>> = {
  home: { en: '', fr: '', ro: '', it: '', es: '', ar: '', ru: '', el: '', de: '', nl: '', pl: '', hu: '', bg: '', sr: '' },
  music: { en: 'music', fr: 'musique', ro: 'muzica', it: 'musica', es: 'musica', ar: 'musiqa', ru: 'muzyka', el: 'mousiki', de: 'musik', nl: 'muziek', pl: 'muzyka', hu: 'zene', bg: 'muzika', sr: 'muzika' },
  videos: { en: 'videos', fr: 'videos', ro: 'videoclipuri', it: 'video', es: 'videos', ar: 'fidyu', ru: 'video', el: 'vinteo', de: 'videos', nl: 'videos', pl: 'wideo', hu: 'videok', bg: 'videoklipove', sr: 'video' },
  news: { en: 'news', fr: 'actualites', ro: 'noutati', it: 'news', es: 'noticias', ar: 'akhbar', ru: 'novosti', el: 'nea', de: 'news', nl: 'nieuws', pl: 'aktualnosci', hu: 'hirek', bg: 'novini', sr: 'vesti' },
  shows: { en: 'shows', fr: 'concerts', ro: 'concerte', it: 'concerti', es: 'conciertos', ar: 'hafalat', ru: 'kontserty', el: 'synavlies', de: 'konzerte', nl: 'concerten', pl: 'koncerty', hu: 'koncertek', bg: 'koncerti', sr: 'koncerti' },
  shop: { en: 'shop', fr: 'boutique', ro: 'magazin', it: 'negozio', es: 'tienda', ar: 'matjar', ru: 'magazin', el: 'katastima', de: 'shop', nl: 'winkel', pl: 'sklep', hu: 'bolt', bg: 'magazin', sr: 'prodavnica' },
  about: { en: 'about', fr: 'a-propos', ro: 'despre', it: 'chi-siamo', es: 'sobre-nosotros', ar: 'man-nahnu', ru: 'o-nas', el: 'schetika', de: 'ueber-uns', nl: 'over-ons', pl: 'o-nas', hu: 'rolunk', bg: 'za-nas', sr: 'o-nama' },
  gallery: { en: 'gallery', fr: 'galerie', ro: 'galerie', it: 'galleria', es: 'galeria', ar: 'maarad', ru: 'galereya', el: 'gkaleri', de: 'galerie', nl: 'galerij', pl: 'galeria', hu: 'galeria', bg: 'galeriya', sr: 'galerija' },
  press: { en: 'press', fr: 'presse', ro: 'presa', it: 'stampa', es: 'prensa', ar: 'sahafa', ru: 'pressa', el: 'typos', de: 'presse', nl: 'pers', pl: 'prasa', hu: 'sajto', bg: 'presa', sr: 'stampa' },
  newsletter: { en: 'newsletter', fr: 'newsletter', ro: 'newsletter', it: 'newsletter', es: 'boletin', ar: 'nashra', ru: 'rassylka', el: 'enimerotiko', de: 'newsletter', nl: 'nieuwsbrief', pl: 'newsletter', hu: 'hirlevel', bg: 'byuletin', sr: 'bilten' },
  contact: { en: 'contact', fr: 'contact', ro: 'contact', it: 'contatti', es: 'contacto', ar: 'ittisal', ru: 'kontakty', el: 'epikoinonia', de: 'kontakt', nl: 'contact', pl: 'kontakt', hu: 'kapcsolat', bg: 'kontakt', sr: 'kontakt' },
  collab: { en: 'collaborate', fr: 'collaborer', ro: 'colaborari', it: 'collaborazioni', es: 'colaboraciones', ar: 'taawun', ru: 'sotrudnichestvo', el: 'synergasies', de: 'mitmachen', nl: 'samenwerken', pl: 'wspolpraca', hu: 'egyuttmukodes', bg: 'sarabotka', sr: 'saradnja' },
  links: { en: 'links', fr: 'liens', ro: 'linkuri', it: 'link', es: 'enlaces', ar: 'rawabit', ru: 'ssylki', el: 'syndesmoi', de: 'links', nl: 'links', pl: 'linki', hu: 'linkek', bg: 'vrazki', sr: 'linkovi' },
  faq: { en: 'faq', fr: 'faq', ro: 'intrebari-frecvente', it: 'domande-frequenti', es: 'preguntas-frecuentes', ar: 'asila', ru: 'voprosy', el: 'syxnes-erotiseis', de: 'faq', nl: 'faq', pl: 'faq', hu: 'gyik', bg: 'vaprosi', sr: 'pitanja' },
  accessibility: { en: 'accessibility', fr: 'accessibilite', ro: 'accesibilitate', it: 'accessibilita', es: 'accesibilidad', ar: 'wusul', ru: 'dostupnost', el: 'prosvasimotita', de: 'barrierefreiheit', nl: 'toegankelijkheid', pl: 'dostepnosc', hu: 'akadalymentesseg', bg: 'dostapnost', sr: 'pristupacnost' },
  privacy: { en: 'privacy', fr: 'confidentialite', ro: 'confidentialitate', it: 'privacy', es: 'privacidad', ar: 'khususiya', ru: 'konfidentsialnost', el: 'aporrito', de: 'datenschutz', nl: 'privacy', pl: 'prywatnosc', hu: 'adatvedelem', bg: 'poveritelnost', sr: 'privatnost' },
  cookies: { en: 'cookies', fr: 'cookies', ro: 'cookies', it: 'cookie', es: 'cookies', ar: 'cookies', ru: 'cookies', el: 'cookies', de: 'cookies', nl: 'cookies', pl: 'cookies', hu: 'sutik', bg: 'cookies', sr: 'kolacici' },
  terms: { en: 'terms', fr: 'conditions', ro: 'termeni', it: 'termini', es: 'condiciones', ar: 'shurut', ru: 'usloviya', el: 'oroi', de: 'agb', nl: 'voorwaarden', pl: 'regulamin', hu: 'feltetelek', bg: 'usloviya', sr: 'uslovi' },
  shipping: { en: 'shipping-returns', fr: 'livraison-retours', ro: 'livrare-retur', it: 'spedizioni-resi', es: 'envios-devoluciones', ar: 'shahn-irja', ru: 'dostavka-vozvrat', el: 'apostoli-epistrofes', de: 'versand-ruecksendung', nl: 'verzending-retour', pl: 'wysylka-zwroty', hu: 'szallitas-visszakuldes', bg: 'dostavka-vrashtane', sr: 'dostava-povracaj' },
  notFound: { en: '404', fr: '404', ro: '404', it: '404', es: '404', ar: '404', ru: '404', el: '404', de: '404', nl: '404', pl: '404', hu: '404', bg: '404', sr: '404' },
};

/** Site-relative URL of a page in a language, e.g. path('shows','fr') → /fr/concerts/ */
export const path = (key: PageKey, lang: Locale): string => {
  const s = slugs[key][lang];
  return `/${lang}/${s ? s + '/' : ''}`;
};

/** Pages that get a sitemap entry and hreflang alternates (all except 404). */
export const indexablePages = pageKeys.filter((k) => k !== 'notFound');

/** Find which page a URL path belongs to (used by 404 + language switcher). */
export const matchPath = (pathname: string): { lang: Locale; key: PageKey } | null => {
  for (const lang of locales) for (const key of pageKeys) if (path(key, lang) === pathname) return { lang, key };
  return null;
};
