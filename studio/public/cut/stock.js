// Free footage for B-roll, found from the lyrics. Every result carries its licence and creator, so the
// app can credit it (CC BY needs a credit; CC0 / public domain does not, we credit anyway).
// Keyless: Wikimedia Commons (video + photos, CC/PD), Openverse (CC photos), Internet Archive (public-domain films).
// With the user's own free key (Settings): Pexels, Pixabay.
// The parse* functions are pure (tested with recorded response shapes); search() does the network.

const STOP = new Set('the and you your for that this with from have are was were but not all can will just into out our its it’s it\'s his her she him they them then than when what who why how where there their been being over under again more most some such only own same too very about after before down off once here each few both nor any because while does did doing would could should i me my we us a an of to in on at by is be as or if so no do up oh yeah la na hey ooh ah got get let like know now one way still ever never cant can\'t dont don\'t im i\'m ill i\'ll youre you\'re'.split(' '));
/** The 1-6 most useful search words in a set of lyric lines (nouns and images beat function words). */
export function lyricKeywords(lines, max = 6) {
  const count = new Map();
  for (const l of [].concat(lines)) for (const w of String(l).toLowerCase().normalize('NFKD').replace(/[^\p{L}\s'-]/gu, ' ').split(/\s+/)) { const k = w.replace(/^'+|'+$/g, ''); if (k.length < 4 || STOP.has(k)) continue; count.set(k, (count.get(k) || 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, max).map(([w]) => w);
}
const strip = (html) => String(html || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Wikimedia Commons: action=query generator=search (namespace 6 = files), prop=imageinfo. */
export function commonsUrl(q, kind = 'video') {
  const p = new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '20', gsrsearch: `${kind === 'video' ? 'filetype:video' : 'filetype:bitmap'} ${q}`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '320' });
  return `https://commons.wikimedia.org/w/api.php?${p}`;
}
export function parseCommons(j) {
  return Object.values(j?.query?.pages || {}).map((pg) => { const ii = pg.imageinfo?.[0]; if (!ii) return null; const md = ii.extmetadata || {};
    return { source: 'Wikimedia Commons', kind: /^video\//.test(ii.mime) ? 'video' : 'image', title: strip(md.ObjectName?.value || pg.title?.replace(/^File:/, '')), url: ii.url, thumb: ii.thumburl || ii.url, size: ii.size, mime: ii.mime,
      licence: strip(md.LicenseShortName?.value) || 'see page', creator: strip(md.Artist?.value) || 'unknown', page: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(pg.title || '')}` }; })
    .filter((r) => r && r.url && /^(video\/(webm|mp4|ogg)|image\/(jpeg|png|webp))/.test(r.mime) && (!r.size || r.size < 80e6) && /cc|public domain|pd|gfdl/i.test(r.licence));
}
/** Openverse (WordPress, keyless): CC-licensed photos. */
export const openverseUrl = (q) => `https://api.openverse.org/v1/images/?${new URLSearchParams({ q, page_size: '20', license_type: 'commercial,modification', mature: 'false' })}`;
export function parseOpenverse(j) {
  return (j?.results || []).map((r) => ({ source: 'Openverse', kind: 'image', title: strip(r.title), url: r.url, thumb: r.thumbnail || r.url, licence: `${String(r.license || '').toUpperCase()} ${r.license_version || ''}`.trim(), creator: strip(r.creator) || 'unknown', page: r.foreign_landing_url || r.url })).filter((r) => r.url);
}
/** Internet Archive: public-domain films (Prelinger etc.); files are listed by the metadata API. */
export const archiveSearchUrl = (q) => `https://archive.org/advancedsearch.php?${new URLSearchParams({ q: `(${q}) AND mediatype:movies AND licenseurl:*publicdomain*`, 'fl[]': 'identifier,title,creator,licenseurl', rows: '12', output: 'json' })}`;
export function parseArchiveSearch(j) { return (j?.response?.docs || []).map((d) => ({ id: d.identifier, title: strip(d.title), creator: strip([].concat(d.creator || 'unknown')[0]), licence: /publicdomain\/zero/.test(d.licenseurl || '') ? 'CC0' : 'Public domain' })).filter((d) => d.id); }
export function pickArchiveFile(meta, doc) {
  const f = (meta?.files || []).filter((x) => /\.mp4$/i.test(x.name) && (+x.size || 0) < 120e6).sort((a, b) => (+a.size || 0) - (+b.size || 0))[0]; if (!f) return null;
  return { source: 'Internet Archive', kind: 'video', title: doc.title, url: `https://archive.org/download/${encodeURIComponent(doc.id)}/${encodeURIComponent(f.name)}`, thumb: `https://archive.org/services/img/${encodeURIComponent(doc.id)}`, licence: doc.licence, creator: doc.creator, page: `https://archive.org/details/${encodeURIComponent(doc.id)}`, size: +f.size || 0 };
}
/** Pexels (free key from pexels.com/api): videos; credit "Video by <name> on Pexels". */
export const pexelsUrl = (q) => `https://api.pexels.com/videos/search?${new URLSearchParams({ query: q, per_page: '15', size: 'medium' })}`;
export function parsePexels(j) {
  return (j?.videos || []).map((v) => { const f = (v.video_files || []).filter((x) => /mp4/.test(x.file_type || 'mp4') && (x.width || 0) <= 1920).sort((a, b) => (b.width || 0) - (a.width || 0))[0]; return f && { source: 'Pexels', kind: 'video', title: `Pexels ${v.id}`, url: f.link, thumb: v.image, licence: 'Pexels licence', creator: v.user?.name || 'unknown', page: v.url, duration: v.duration }; }).filter(Boolean);
}
/** Pixabay (free key from pixabay.com/api/docs): videos. */
export const pixabayUrl = (q, key) => `https://pixabay.com/api/videos/?${new URLSearchParams({ key, q, per_page: '15', safesearch: 'true' })}`;
export function parsePixabay(j) {
  return (j?.hits || []).map((h) => { const v = h.videos?.medium || h.videos?.small; return v?.url && { source: 'Pixabay', kind: 'video', title: strip(h.tags) || `Pixabay ${h.id}`, url: v.url, thumb: v.thumbnail || h.videos?.tiny?.thumbnail || '', licence: 'Pixabay licence', creator: h.user || 'unknown', page: h.pageURL, duration: h.duration }; }).filter(Boolean);
}

/** The credit line for a caption / description. */
export const credit = (r) => `${r.title ? `"${r.title}" ` : ''}by ${r.creator} (${r.licence}) via ${r.source}`;

/**
 * Search every source that can run (keyless always; Pexels/Pixabay when a key is set).
 * keys: { pexels, pixabay }. Returns results grouped, videos first. One failing source never stops the others.
 */
export async function searchStock(q, { keys = {}, kinds = ['video', 'image'], fetcher = fetch, signal } = {}) {
  const get = async (url, headers) => { const r = await fetcher(url, { headers, signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
  const jobs = [];
  if (kinds.includes('video')) jobs.push(get(commonsUrl(q, 'video')).then(parseCommons));
  if (kinds.includes('image')) { jobs.push(get(commonsUrl(q, 'image')).then(parseCommons)); jobs.push(get(openverseUrl(q)).then(parseOpenverse)); }
  if (kinds.includes('video')) jobs.push(get(archiveSearchUrl(q)).then(async (j) => { const docs = parseArchiveSearch(j).slice(0, 4); const out = []; for (const d of docs) { try { const f = pickArchiveFile(await get(`https://archive.org/metadata/${encodeURIComponent(d.id)}`), d); if (f) out.push(f); } catch { /* one film without a usable file is skipped */ } } return out; }));
  if (keys.pexels && kinds.includes('video')) jobs.push(get(pexelsUrl(q), { Authorization: keys.pexels }).then(parsePexels));
  if (keys.pixabay && kinds.includes('video')) jobs.push(get(pixabayUrl(q, keys.pixabay)).then(parsePixabay));
  const settled = await Promise.allSettled(jobs); const results = [], errors = [];
  for (const s of settled) if (s.status === 'fulfilled') results.push(...s.value); else errors.push(s.reason?.message || String(s.reason));
  const seen = new Set(); const uniq = results.filter((r) => !seen.has(r.url) && seen.add(r.url));
  return { results: uniq.sort((a, b) => (a.kind === 'video' ? 0 : 1) - (b.kind === 'video' ? 0 : 1)), errors };
}
