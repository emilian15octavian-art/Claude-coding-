// 🧠 Asset brain (CF-1, docs/plans/content-factory.md): the band's real assets, indexed at build time by
// .claude/tools/index-assets.mjs into data/soundbank-manifest.json (tracks, lyric lines from the band's own sheets with
// their timings, reels that exist in public/reels, official videos). The Promoter and the wave factory pick assets
// here, so every draft carries at least one real asset reference; a text-only promo blurb is rejected.
// Nothing is invented here: lyric lines come only from content-lyrics/, stems are listed as missing until they exist.
import MANIFEST from './soundbank-manifest.js'; // generated next to data/soundbank-manifest.json (no JSON import: workerd rejects it)

export { MANIFEST };
const BY_ID = new Map(MANIFEST.assets.map((a) => [a.id, a]));
export const assetById = (id) => BY_ID.get(String(id || '')) ?? null;
export const resolveAssets = (ids) => (Array.isArray(ids) ? ids : []).map(assetById).filter(Boolean);
export const assetsOf = (kind) => MANIFEST.assets.filter((a) => a.kind === kind);

// Promoter themes (PROMO_THEMES, the WHYS, the comic) → the factory's five themes
export const promoTheme = (theme, song = null) => {
  const t = String(theme || '');
  if (t === 'faith' || t === 'whyfaith') return 'faith';
  if (t === 'song') return assetById(`track:${song}`)?.theme ?? 'doubt';
  if (/^why(job|slow|free|post|share)$/.test(t)) return 'after-day-jobs';
  return 'romania-diy';
};

// the song a slot is about: a health.json song ({ title, url }) or a manifest slug
const slugOf = (song) => {
  if (!song) return null;
  if (typeof song === 'string') return assetById(`track:${song}`) ? song : null;
  const fromUrl = String(song.url || '').match(/\/music\/([a-z0-9-]+)\/?$/)?.[1];
  if (fromUrl && assetById(`track:${fromUrl}`)) return fromUrl;
  const n = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/z/g, 's');
  return assetsOf('track').find((t) => n(t.title) === n(song.title))?.song ?? null;
};

// Picks the assets for one brief: { theme, song, format, k, reel } → [primary, track]. The primary is a reel (the
// brief's own reel, else a clip of the song, else one on the theme) for video formats, and a lyric line otherwise
// (hook lines first, then timed lines). `k` rotates deterministically, so a day's slots get different lines.
export const pickAssets = ({ theme = 'faith', song = null, format = 'carousel', k = 0, reel = null, exclude = [] } = {}) => {
  const skip = new Set(exclude);
  const s = slugOf(song) ?? assetsOf('track').find((t) => t.theme === promoTheme(theme))?.song ?? assetsOf('track')[0]?.song ?? null;
  const track = s ? assetById(`track:${s}`) : null;
  const rot = (xs) => (xs.length ? xs[((k % xs.length) + xs.length) % xs.length] : null);
  let primary = null;
  if (format === 'reel' || format === 'video') {
    primary = (reel && assetById(`clip:${reel}`)) || rot(assetsOf('clip').filter((c) => c.song === s && c.reelTheme === 'song' && !skip.has(c.id)))
      || rot(assetsOf('clip').filter((c) => c.theme === promoTheme(theme, s) && !skip.has(c.id)));
  }
  if (!primary) {
    const lines = assetsOf('lyric').filter((l) => l.song === s && !skip.has(l.id));
    primary = rot(lines.filter((l) => l.hook && l.at != null)) || rot(lines.filter((l) => l.hook)) || rot(lines.filter((l) => l.at != null)) || rot(lines);
  }
  return [primary, track].filter((a, i, all) => a && all.findIndex((b) => b?.id === a.id) === i);
};

// The facts a rewrite may use, all from the assets themselves (and the band's true story in BRAND)
export const mmss = (sec) => (typeof sec === 'number' && sec >= 0 ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}` : null);
export const assetFacts = (assets) => {
  const list = Array.isArray(assets) ? assets : [];
  const track = list.find((a) => a.kind === 'track') ?? (list.find((a) => a.song) ? assetById(`track:${list.find((a) => a.song).song}`) : null);
  const lyric = list.find((a) => a.kind === 'lyric') ?? (track ? assetsOf('lyric').find((l) => l.song === track.song && l.hook) ?? assetsOf('lyric').find((l) => l.song === track.song) : null);
  const timed = list.find((a) => a.kind === 'lyric' && a.at != null) ?? (lyric?.at != null ? lyric : null);
  return {
    song: track?.song ?? null, title: track?.title ?? null, genre: track?.genre || 'heavy music', meaning: track?.meaning ?? '',
    line: lyric ? lyric.line.replace(/[,.;:]+$/, '') : null, at: mmss(timed?.at), hashtags: track?.hashtags ?? [], theme: track?.theme ?? list[0]?.theme ?? 'faith',
  };
};

// Draft check: a draft must carry ≥ 1 asset id that exists in the manifest. Text-only blurbs are rejected.
export const checkDraft = (draft) => {
  const ids = Array.isArray(draft?.assets) ? draft.assets : [];
  if (!ids.length) return { ok: false, why: 'no asset attached: text-only promo blurbs are rejected (attach a clip, lyric line or track from the soundbank)' };
  const unknown = ids.filter((id) => !assetById(id));
  if (unknown.length) return { ok: false, why: `unknown asset(s) ${unknown.join(', ')}: only files in data/soundbank-manifest.json count` };
  return { ok: true, why: '' };
};
