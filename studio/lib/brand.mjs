// Brand kit: defaults from studio/brand/brand.json (the site's font, colours, logo, text styles),
// overridable per machine with <data>/brand.json and per project with graph.brand.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './util.mjs';

export const BRAND_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'brand');

const merge = (a, b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b === undefined ? a : b;
  const o = { ...a }; for (const k of Object.keys(b)) o[k] = merge(a?.[k], b[k]); return o;
};

export async function loadBrand(dataDir) {
  const base = await readJson(path.join(BRAND_DIR, 'brand.json'), {});
  const local = dataDir ? await readJson(path.join(dataDir, 'brand.json'), null) : null;
  return resolveBrand(merge(base, local || {}));
}

export function resolveBrand(b, projectOverride) {
  const out = merge(b, projectOverride || {});
  const abs = (f, dir = BRAND_DIR) => (f && !path.isAbsolute(f) ? path.join(dir, f) : f);
  out.fonts.dir = abs(out.fonts.dir === '.' ? '' : out.fonts.dir) || BRAND_DIR;
  out.logo.file = abs(out.logo.file);
  return out;
}

/** "#e5383b" -> ASS "&H003B38E5" (AABBGGRR). Accepts brand colour names too. */
export function assColor(c, brand, alpha = 0) {
  const hex = (brand?.colors?.[c] || c || '#ffffff').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => hex.slice(i, i + 2));
  return `&H${alpha.toString(16).padStart(2, '0').toUpperCase()}${b}${g}${r}`.toUpperCase();
}
