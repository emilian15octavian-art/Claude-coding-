// Brand kit: the studio works for any artist. Three modes:
//   bd316  - Bleeding Debts 316 defaults (name, site line, hashtags, logo)
//   custom - your own artist name, site/link line, hashtags and logo image
//   none   - neutral: no logo, no site line, no brand words added anywhere
// Stored on the device (localStorage); a project remembers the brand it was made with (P.brand).

export const BD316 = { mode: 'bd316', name: 'Bleeding Debts 316', site: 'bleedingdebts316.com', tags: ['#christianmetal', '#bleedingdebts316', '#metalcore', '#newmusic', '#romania', '#worship', '#metal', '#heavymusic'], about: 'Romanian Christian metal duo (Mr. D.I.P. and Rush The Flow)', logo: 'brand/logo-white.png' };
const NEUTRAL_TAGS = ['#newmusic', '#music', '#musicvideo', '#songoftheday'];
const KEY = 'brandKit';

const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
export function getBrand() {
  let b = null;
  try { b = JSON.parse(ls()?.getItem(KEY) || 'null'); } catch (e) { b = null; void e; }
  if (!b || b.mode === 'bd316') return { ...BD316 };
  if (b.mode === 'none') return { mode: 'none', name: '', site: '', tags: NEUTRAL_TAGS, about: '', logo: '' };
  return { mode: 'custom', name: (b.name || '').trim(), site: (b.site || '').trim(), tags: cleanTags(b.tags).length ? cleanTags(b.tags) : NEUTRAL_TAGS, about: (b.about || '').trim(), logo: b.logo || '' };
}
export function setBrand(b) { ls()?.setItem(KEY, JSON.stringify(b)); }
export function cleanTags(t) {
  const arr = Array.isArray(t) ? t : String(t || '').split(/[\s,]+/);
  return [...new Set(arr.map((x) => x.trim()).filter(Boolean).map((x) => `#${x.replace(/^#+/, '').replace(/[^\p{L}0-9_]/gu, '')}`).filter((x) => x.length > 1))].slice(0, 12);
}
export const hasLogo = (b = getBrand()) => b.mode !== 'none' && !!b.logo;
export const siteLine = (b = getBrand()) => (b.site ? `Full song: ${b.site}` : '');

/** Swap the BD316 words in built-in template text for the active brand (or drop them). */
export function brandText(s, b = getBrand()) {
  if (s == null || b.mode === 'bd316') return s;
  const name = b.name || '';
  let out = String(s)
    .replace(/A FILM BY BLEEDING DEBTS 316/g, name ? `A FILM BY ${name.toUpperCase()}` : 'A FILM')
    .replace(/BLEEDING DEBTS 316/g, name.toUpperCase())
    .replace(/Bleeding Debts 316/g, name)
    .replace(/(https?:\/\/)?(www\.)?bleedingdebts316\.com/gi, b.site || '')
    .replace(/#bleedingdebts316/gi, name ? `#${name.replace(/[^\p{L}0-9]/gu, '').toLowerCase()}` : '')
    .replace(/\bbleedingdebts316\b/gi, b.site || name || '')
    .replace(/\bBD316\b/g, name || '')
    .replace(/Romanian Christian metal/gi, b.about ? b.about.split(/[,(]/)[0].trim() : 'New music');
  out = out.replace(/\s+·\s+(?=·|$)/g, '').replace(/^\s*·\s*/, '').replace(/[ \t]{2,}/g, ' ').trim();
  return out || (name ? name.toUpperCase() : 'NEW MUSIC');
}

/** Image-cache key of a logo sticker: the built-in BD316 logo, or the artist logo stored on the sticker. */
export const logoKey = (s) => (s?.src ? `logo:${s.src.length}:${s.src.slice(-32)}` : 'logo');
/** Extra fields for a new logo sticker: a custom artist's logo travels with the project. */
export const logoSrc = (b = getBrand()) => (b.mode === 'custom' && b.logo ? { src: b.logo } : {});
