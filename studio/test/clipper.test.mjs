// Clipper + free-footage parsers: pure logic, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findClips } from '../public/cut/clipper.js';
import { lyricKeywords, parseCommons, parseOpenverse, parseArchiveSearch, pickArchiveFile, parsePexels, parsePixabay, searchStock, credit, commonsUrl } from '../public/cut/stock.js';

// a 10-minute talk: mostly calm, with two hot moments (laughs/shouting + movement) at 2:00 and 7:30
function talk() {
  const fps = 10, n = 600 * fps, rms = new Float32Array(n), motion = new Float32Array(n), voice = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / fps; rms[i] = 0.2 + 0.05 * Math.sin(t * 3) + (Math.floor(t) % 7 === 0 ? -0.15 : 0); voice[i] = 0.6; motion[i] = 0.1; }
  for (const [a, b] of [[120, 150], [450, 478]]) for (let i = a * fps; i < b * fps; i++) { rms[i] = 0.8; motion[i] = 0.9; voice[i] = 1; }
  return { fps, rms, motion, voice };
}

test('Clipper finds the two hot moments first, as 30 s shorts that do not overlap', () => {
  const clips = findClips(talk(), 600, { len: 30, count: 4 });
  assert.equal(clips.length, 4);
  const hits = clips.slice(0, 2).map((c) => c.start).sort((a, b) => a - b);
  assert.ok(Math.abs(hits[0] - 120) < 6, `first hot moment at ${hits[0]}`);
  assert.ok(Math.abs(hits[1] - 450) < 6, `second hot moment at ${hits[1]}`);
  for (const c of clips) { assert.ok(c.end - c.start >= 18 && c.end - c.start <= 37.5, `length ${c.end - c.start}`); assert.ok(c.start >= 0 && c.end <= 600); }
  for (let i = 0; i < clips.length; i++) for (let j = i + 1; j < clips.length; j++) assert.ok(clips[i].end <= clips[j].start || clips[j].end <= clips[i].start, 'overlap');
  assert.match(clips[0].why, /movement|loud/);
});

test('Clipper handles a clip shorter than the target and needs sound', () => {
  const s = { fps: 10, rms: new Float32Array(120).fill(0.3) };
  const c = findClips(s, 12, { len: 30 }); assert.equal(c.length, 1); assert.equal(c[0].start, 0);
  assert.throws(() => findClips({ fps: 10 }, 60), /sound/);
});

test('lyric keywords skip filler words', () => {
  const k = lyricKeywords(['Oh yeah the fire in the night', 'Fire and blood, the night will fall', 'I am standing in the storm']);
  assert.deepEqual(k.slice(0, 2), ['night', 'fire']);
  assert.ok(!k.includes('yeah') && !k.includes('the'));
});

test('free-footage parsers keep licence + creator and drop unusable files', () => {
  const commons = { query: { pages: {
    1: { title: 'File:Storm.webm', imageinfo: [{ url: 'https://upload.wikimedia.org/a/Storm.webm', thumburl: 'https://upload.wikimedia.org/t.jpg', mime: 'video/webm', size: 5e6, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Storm.webm', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a href="x">Jane Doe</a>' } } }] },
    2: { title: 'File:Huge.webm', imageinfo: [{ url: 'https://x/huge.webm', mime: 'video/webm', size: 900e6, extmetadata: { LicenseShortName: { value: 'CC0' } } }] },
    3: { title: 'File:Doc.pdf', imageinfo: [{ url: 'https://x/doc.pdf', mime: 'application/pdf', size: 1e5, extmetadata: { LicenseShortName: { value: 'CC0' } } }] },
    4: { title: 'File:Fair.jpg', imageinfo: [{ url: 'https://x/fair.jpg', mime: 'image/jpeg', size: 1e5, extmetadata: { LicenseShortName: { value: 'Fair use' } } }] },
  } } };
  const r = parseCommons(commons); assert.equal(r.length, 1); assert.equal(r[0].creator, 'Jane Doe'); assert.equal(r[0].licence, 'CC BY-SA 4.0'); assert.equal(r[0].kind, 'video');
  assert.match(credit(r[0]), /Jane Doe \(CC BY-SA 4.0\) via Wikimedia Commons/);
  assert.match(commonsUrl('storm', 'video'), /filetype%3Avideo\+storm/);
  const ov = parseOpenverse({ results: [{ title: 'Night sky', url: 'https://x/n.jpg', thumbnail: 'https://x/t', license: 'by', license_version: '2.0', creator: 'Ana', foreign_landing_url: 'https://flickr/x' }] });
  assert.equal(ov[0].licence, 'BY 2.0');
  const docs = parseArchiveSearch({ response: { docs: [{ identifier: 'Storm1950', title: 'Storm', creator: ['Prelinger'], licenseurl: 'http://creativecommons.org/publicdomain/mark/1.0/' }] } });
  const f = pickArchiveFile({ files: [{ name: 'big.mp4', size: '900000000' }, { name: 'small.mp4', size: '20000000' }, { name: 'x.ogv', size: '100' }] }, docs[0]);
  assert.equal(f.url, 'https://archive.org/download/Storm1950/small.mp4'); assert.equal(f.licence, 'Public domain');
  const px = parsePexels({ videos: [{ id: 1, url: 'https://pexels/1', image: 'i', duration: 9, user: { name: 'Bo' }, video_files: [{ link: 'https://v/4k.mp4', width: 3840, file_type: 'video/mp4' }, { link: 'https://v/hd.mp4', width: 1920, file_type: 'video/mp4' }] }] });
  assert.equal(px[0].url, 'https://v/hd.mp4');
  const pb = parsePixabay({ hits: [{ id: 2, tags: 'fire, night', pageURL: 'https://pixabay/2', user: 'Cy', duration: 12, videos: { medium: { url: 'https://p/m.mp4', thumbnail: 't' } } }] });
  assert.equal(pb[0].creator, 'Cy');
});

test('searchStock: one failing source never stops the others; keys add Pexels', async () => {
  const seen = [];
  const fetcher = async (url, o) => { seen.push([url, o?.headers]);
    if (url.includes('openverse')) return { ok: false, status: 503 };
    if (url.includes('commons')) return { ok: true, json: async () => ({ query: { pages: { 1: { title: 'File:A.webm', imageinfo: [{ url: `https://c/${seen.length}.webm`, mime: 'video/webm', size: 1, extmetadata: { LicenseShortName: { value: 'CC0' } } }] } } } }) };
    if (url.includes('advancedsearch')) return { ok: true, json: async () => ({ response: { docs: [] } }) };
    if (url.includes('pexels')) return { ok: true, json: async () => ({ videos: [] }) };
    return { ok: false, status: 404 }; };
  const r = await searchStock('storm', { fetcher, keys: { pexels: 'KEY' } });
  assert.ok(r.results.length >= 1); assert.equal(r.errors.length, 1);
  const px = seen.find(([u]) => u.includes('pexels')); assert.equal(px[1].Authorization, 'KEY');
  assert.ok(!seen.some(([u]) => u.includes('pixabay')), 'no Pixabay call without a key');
});
