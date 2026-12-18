// v5: lyric detection + alignment, Drive links, long-form editing grammar, retention engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignSheet, wordsToLines, chunksToWords, wordSim, lyricTextItems, reviewFlags } from '../public/cut/lyricsai.js';

const SHEET = ['Fire in the city night', 'We never needed a label', 'Grace in the noise', 'Loud and free forever'];
// what Whisper typically hears on a sung track: misspellings, a dropped word, an extra word, [Music]
const HEARD = [['fire', 1.5], ['in', 1.8], ['the', 1.95], ['sitty', 2.1], ['night', 2.5], ['we', 3.6], ['neva', 3.8], ['needed', 4.1], ['a', 4.5], ['labell', 4.6],
  ['oh', 5.4], ['grace', 6.0], ['in', 6.4], ['noise', 6.7], ['loud', 8.0], ['and', 8.3], ['free', 8.5], ['forever', 8.9]].map(([w, s]) => ({ w, s, e: s + 0.25 }));

test('Whisper chunks become clean timed words (noise tags dropped)', () => {
  const w = chunksToWords([{ text: ' [Music]', timestamp: [0, 1] }, { text: ' Fire', timestamp: [1.5, 1.8] }, { text: ' in', timestamp: [1.8, null] }, { text: '♪', timestamp: [2, 2.2] }]);
  assert.deepEqual(w.map((x) => x.w), ['Fire', 'in']); assert.equal(w[1].e, 2.1);
});

test('heard words group into readable lines on pauses', () => {
  const lines = wordsToLines(HEARD);
  assert.ok(lines.length >= 4 && lines.length <= 6, `${lines.length} lines`);
  assert.equal(lines[0].text, 'fire in the sitty night'); assert.equal(lines[0].start, 1.5);
});

test('word similarity catches sung misspellings, not different words', () => {
  assert.ok(wordSim('city', 'sitty') >= 0.5); assert.ok(wordSim('never', 'neva') >= 0.5); assert.ok(wordSim('label', 'labell') >= 0.5); assert.ok(wordSim('label', 'table') < 0.5, 'different word: flagged, not replaced');
  assert.ok(wordSim('grace', 'forever') < 0.5); assert.equal(wordSim('Hallelujah!', 'hallelujah'), 1);
});

test('the lyric sheet aligns to the heard words: every line timed, mistakes replaced by your words', () => {
  const r = alignSheet(SHEET, HEARD, { songLen: 12 });
  assert.equal(r.lines.length, 4); assert.equal(r.total, 18);
  assert.deepEqual(r.lines.map((l) => l.text), SHEET, 'your words, not Whisper\'s');
  assert.equal(r.lines[0].start, 1.5); assert.equal(r.lines[1].start, 3.6); assert.equal(r.lines[2].start, 6.0); assert.equal(r.lines[3].start, 8.0);
  assert.ok(r.fixed >= 3, `fixed ${r.fixed} misheard words`);
  const the = r.lines[2].words.find((w) => w.w === 'the'); assert.ok(the.guess && the.s > 6.0 && the.s < 6.7, 'missing word timed between neighbours');
  assert.ok(reviewFlags(r.lines[1]).includes('label'), 'misheard word flagged for review');
  for (let i = 1; i < r.lines.length; i++) assert.ok(r.lines[i - 1].end <= r.lines[i].start, 'lines never overlap');
});

test('alignment survives a missed first line and a heard line that is not in the sheet', () => {
  const heard = [...HEARD.slice(5), { w: 'yeah', s: 9.5, e: 9.7 }, { w: 'yeah', s: 9.8, e: 10 }];
  const r = alignSheet(SHEET, heard, { songLen: 12 });
  assert.equal(r.lines[1].start, 3.6); assert.ok(r.lines[0].start < 3.6 && r.lines[0].end <= 3.6, 'unheard first line placed before the second');
  assert.equal(r.lines[3].words.at(-1).s, 8.9);
});

test('a whole song (80 lines) aligns quickly', () => {
  const sheet = [], heard = []; let t = 0;
  for (let i = 0; i < 80; i++) { const words = ['holy', 'fire', 'burn', `line${i}`, 'in', 'me']; sheet.push(words.join(' ')); for (const w of words) { heard.push({ w: i % 7 === 0 && w === 'burn' ? 'born' : w, s: t, e: t + 0.3 }); t += 0.4; } t += 1; }
  const a = performance.now(); const r = alignSheet(sheet, heard); const ms = performance.now() - a;
  assert.ok(ms < 1500, `${ms.toFixed(0)} ms`); assert.equal(r.lines.length, 80); assert.ok(r.matched >= 470);
  assert.equal(r.lines[50].words[3].w, 'line50'); assert.ok(Math.abs(r.lines[50].start - heard[300].s) < 0.01);
});

test('timeline lyric items keep word times for karaoke', () => {
  const r = alignSheet(SHEET, HEARD, { songLen: 12 });
  const items = lyricTextItems(r.lines, { offset: 1, len: 10, uid: (p) => `${p}1` });
  assert.equal(items.length, 4); assert.equal(items[0].start, 0.5); assert.deepEqual(items[0].wt.slice(0, 2), [0, 0.3]);
  assert.ok(items.every((t) => t.lyric && t.end > t.start)); assert.ok(items[1].review?.includes('label'));
});

// ---------- Drive ----------
import { parseDriveLinks, routeOf, routeFiles, listDriveFolder, downloadDriveFile, apiFileUrl, directFileUrl } from '../public/cut/drive.js';

test('Drive links: files, folders, open?id=, docs, bare ids, duplicates', () => {
  const t = `https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing
  https://drive.google.com/drive/folders/1FoLdErIdXyZ0123456789?usp=drive_link
  https://drive.google.com/open?id=1OpEnIdAbc12345 and again https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view
  https://docs.google.com/document/d/1DoCiD_abcdefghij/edit`;
  assert.deepEqual(parseDriveLinks(t), [{ id: '1FoLdErIdXyZ0123456789', kind: 'folder' }, { id: '1AbCdEfGhIjKlMnOpQrStUv', kind: 'file' }, { id: '1DoCiD_abcdefghij', kind: 'doc' }, { id: '1OpEnIdAbc12345', kind: 'file' }]);
  assert.deepEqual(parseDriveLinks('1AbCdEfGhIjKlMnOpQrStUvWx'), [{ id: '1AbCdEfGhIjKlMnOpQrStUvWx', kind: 'file' }]);
  assert.deepEqual(parseDriveLinks('hello there'), []);
});

test('Drive files are routed: clips, songs, packs (incl. SFX wavs), lyric sheets', () => {
  assert.equal(routeOf('take1.MOV'), 'media'); assert.equal(routeOf('cover.jpg'), 'media');
  assert.equal(routeOf('Cornucopium.wav', 'Songs/Cornucopium.wav'), 'song'); assert.equal(routeOf('master.mp3'), 'song');
  assert.equal(routeOf('hit 03.wav', 'All Sound Effects In One Download/Impacts/hit 03.wav'), 'pack');
  assert.equal(routeOf('Ultra Cyber 01.cube'), 'pack'); assert.equal(routeOf('Plugin Titles.zip'), 'pack'); assert.equal(routeOf('x.drfx'), 'pack');
  assert.equal(routeOf('lyrics.txt'), 'lyrics'); assert.equal(routeOf('song.lrc'), 'lyrics'); assert.equal(routeOf('IMDB Titles.drp'), 'skip');
  const r = routeFiles([{ name: 'a.mp4' }, { name: 'b.cube' }, { name: 'c.txt' }, { name: 'd.m4a' }, { name: 'e.drp' }]);
  assert.deepEqual(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.length])), { media: 1, song: 1, pack: 1, lyrics: 1, skip: 1 });
});

const jsonRes = (j, status = 200) => ({ ok: status < 300, status, json: async () => j });
test('shared Drive folder is listed recursively with pages and skips Google Docs', async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url); const q = decodeURIComponent(url.match(/q=([^&]+)/)[1]); const page = url.includes('pageToken=p2');
    if (q.includes("'ROOT'") && !page) return jsonRes({ nextPageToken: 'p2', files: [{ id: 'f1', name: 'take1.mp4', mimeType: 'video/mp4', size: '5000000' }, { id: 'D1', name: 'LUTs', mimeType: 'application/vnd.google-apps.folder' }] });
    if (q.includes("'ROOT'")) return jsonRes({ files: [{ id: 'g1', name: 'notes', mimeType: 'application/vnd.google-apps.document' }, { id: 'f2', name: 'song.wav', mimeType: 'audio/wav' }] });
    if (q.includes("'D1'")) return jsonRes({ files: [{ id: 'f3', name: 'Cyber.cube', mimeType: 'application/octet-stream', size: '900000' }] });
    return jsonRes({ files: [] });
  };
  const files = await listDriveFolder('ROOT', 'KEY', { fetchFn });
  assert.deepEqual(files.map((f) => f.path), ['take1.mp4', 'LUTs/Cyber.cube', 'song.wav']);
  assert.equal(files[0].size, 5000000); assert.ok(calls.every((u) => u.includes('key=KEY') && u.includes('supportsAllDrives=true')));
  await assert.rejects(listDriveFolder('ROOT', ''), /API key/);
  await assert.rejects(listDriveFolder('X', 'K', { fetchFn: async () => jsonRes({}, 404) }), /Anyone with the link/);
  await assert.rejects(listDriveFolder('X', 'K', { fetchFn: async () => jsonRes({}, 403) }), /Google Drive API/);
});

test('Drive download: native (Capacitor) path, sign-in page detection, browser path with key', async () => {
  const seen = {};
  const Cap = {
    isNativePlatform: () => true, convertFileSrc: (u) => `http://localhost/_capacitor_file_${u}`,
    Plugins: { Filesystem: { downloadFile: async (o) => { seen.dl = o; return { path: `/data/cache/${o.path}` }; }, addListener: async () => ({ remove() {} }) } },
  };
  const vid = new Blob([new Uint8Array(30000)], { type: 'video/mp4' });
  const f = await downloadDriveFile({ id: 'ID1', name: 'take 1.mp4', path: 'Clips/take 1.mp4' }, { Cap, fetchFn: async () => ({ blob: async () => vid }), onProgress: () => {} });
  assert.equal(seen.dl.url, directFileUrl('ID1')); assert.equal(seen.dl.directory, 'CACHE'); assert.equal(f.name, 'take 1.mp4'); assert.equal(f.size, 30000); assert.equal(f.drivePath, 'Clips/take 1.mp4');
  await downloadDriveFile({ id: 'ID2', name: 'a.mp4' }, { Cap, key: 'K', fetchFn: async () => ({ blob: async () => vid }) });
  assert.equal(seen.dl.url, apiFileUrl('ID2', 'K'));
  const html = new Blob(['<html>sign in</html>'], { type: 'text/html' });
  await assert.rejects(downloadDriveFile({ id: 'ID3', name: 'b.mp4' }, { Cap, fetchFn: async () => ({ blob: async () => html }) }), /Anyone with the link/);
  // browser: needs key, streams body
  await assert.rejects(downloadDriveFile({ id: 'ID4', name: 'c.mp4' }, { Cap: null }), /API key/);
  const body = new Blob([new Uint8Array(1234)]).stream();
  const g = await downloadDriveFile({ id: 'ID4', name: 'c.cube' }, { Cap: null, key: 'K', fetchFn: async (u) => { seen.web = u; return { ok: true, status: 200, headers: new Headers({ 'content-length': '1234' }), body }; } });
  assert.equal(g.size, 1234); assert.ok(seen.web.startsWith('https://www.googleapis.com/drive/v3/files/ID4?alt=media'));
});

// ---------- long-form editing grammar + retention ----------
import { autoEdit } from '../public/cut/autoedit.js';
import { TEMPLATES } from '../public/cut/templates.js';
import { layout } from '../public/cut/timeline.js';
import { grammarReport, scaleOf, actionAt, GRAMMAR } from '../public/cut/grammar.js';
import { retentionReport, gapsOf } from '../public/cut/retention.js';
import { audit } from '../public/cut/qa.js';

function longSong(dur = 330, bpm = 100) {
  const step = 60 / bpm; const beats = []; for (let t = 0.3; t < dur; t += step) beats.push(+t.toFixed(3));
  const plan = [['intro', 0.05], ['verse', 0.12], ['chorus', 0.1], ['verse', 0.12], ['chorus', 0.1], ['break', 0.1], ['solo', 0.08], ['chorus', 0.1], ['chorus', 0.13], ['outro', 0.1]];
  let a = 0; const sections = plan.map(([label, f]) => { const s = { label, start: a * dur, end: (a + f) * dur, energy: label === 'chorus' ? 0.9 : 0.4 }; a += f; return s; });
  sections.at(-1).end = dur;
  return { id: 'song', kind: 'audio', name: 'cornucopium.m4a', duration: dur, analysis: { duration: dur, bpm, beats, downbeats: beats.filter((_, i) => i % 4 === 0), kicks: beats, snares: beats.filter((_, i) => i % 2), sections } };
}
// takes filmed at three shot sizes (face height in frame) + B-roll with no person
const SIZES = [{ fh: 0.05, ph: 0.4 }, { fh: 0.18, ph: 0.7 }, { fh: 0.4, ph: 1 }];
const takes = () => Array.from({ length: 12 }, (_, i) => {
  const broll = i >= 9, sz = SIZES[Math.floor(i / 3) % 3], d = 40 + (i % 4) * 15;
  return { id: `m${i}`, kind: 'video', name: `${broll ? 'broll' : 'take'}_${i}.mp4`, duration: d, w: 1920, h: 1080, hasAudio: true,
    track: broll ? [] : Array.from({ length: d }, (_, t) => ({ t, x: 0.5, y: 0.5, w: 0.3, h: sz.ph, face: { x: 0.5, y: 0.3, w: sz.fh * 0.6, h: sz.fh } })),
    samples: Array.from({ length: d * 2 }, (_, j) => ({ t: j / 2, motion: 0.01 + (Math.sin(j * 0.9 + i) > 0.6 ? 0.05 : 0), sharp: 0.6, bright: 0.3, warm: 0.02, green: 0 })) };
});

test('shot size comes from the face/person track', () => {
  const T = takes(), [w, m, c] = [T[0], T[3], T[6]]; assert.equal(scaleOf(w), 'wide'); assert.equal(scaleOf(m), 'mid'); assert.equal(scaleOf(c), 'cu');
  assert.equal(scaleOf(takes()[10]), 'wide'); assert.ok(actionAt(takes()[0], 1) !== 0);
});

test('Director styles: 10 long-form grammars, all build clean 5.5 min edits', () => {
  const ds = TEMPLATES.filter((t) => t.id.startsWith('ds-')); assert.equal(ds.length, 10);
  assert.equal(Object.keys(GRAMMAR).length, 10);
  for (const t of ds) {
    const media = [...takes(), longSong()]; const P = autoEdit({ template: t, media, song: media.at(-1), aspect: '16:9' });
    const D = layout(P).duration; assert.ok(Math.abs(D - 330) < 1, `${t.id} length ${D}`);
    const g = grammarReport(P, layout(P)); assert.equal(g.jumpCuts, 0, `${t.id} jump cuts`);
    assert.ok(g.variety >= 0.66, `${t.id} uses at least 2 shot sizes ${JSON.stringify(g.scales)}`);
    assert.ok(new Set(P.video.map((c) => c.media)).size === 12, `${t.id} uses all 12 files`);
  }
});

test('grammar beats a plain shuffle: fewer same-size cuts, more cuts on action, faster final chorus', () => {
  const tpl = TEMPLATES.find((t) => t.id === 'ds-performance'); const plain = { ...tpl, id: 'plain', grammar: undefined };
  const run = (t) => { const media = [...takes(), longSong()]; const P = autoEdit({ template: t, media, song: media.at(-1), aspect: '16:9' }); return { P, g: grammarReport(P, layout(P)), L: layout(P) }; };
  const a = run(tpl), b = run(plain);
  assert.ok(a.g.sameScale < b.g.sameScale * 0.5, `same-size ${a.g.sameScale} vs ${b.g.sameScale}`);
  const epic = TEMPLATES.find((t) => t.id === 'ds-epic'); const e1 = run(epic), e0 = run({ ...epic, grammar: undefined });
  assert.ok(e1.g.progression > e0.g.progression + 0.08, `epic build wide->close ${e1.g.progression} vs ${e0.g.progression}`);
  assert.ok(a.g.onAction >= b.g.onAction, `on action ${a.g.onAction} vs ${b.g.onAction}`);
  const secs = longSong().analysis.sections.filter((s) => s.label === 'chorus');
  const shotLen = (r, s) => { const ix = r.L.starts.map((t, i) => [t, i]).filter(([t]) => t >= s.start && t < s.end); return ix.length ? (s.end - s.start) / ix.length : 99; };
  assert.ok(shotLen(a, secs.at(-1)) < shotLen(a, secs[0]) * 0.8, `last chorus ${shotLen(a, secs.at(-1)).toFixed(2)} s vs first ${shotLen(a, secs[0]).toFixed(2)} s per shot`);
});

test('retention engine: shorts hook by 1 s, change every 3 s, open loop pays off, loop seam', () => {
  for (const id of ['rt-loop', 'rt-curiosity', 'rt-lyric-hook', 'bd-velocity', 'bd-cinematic', 'bd-worship']) {
    const tpl = TEMPLATES.find((t) => t.id === id); const media = [...takes(), longSong(60, 100)];
    const P = autoEdit({ template: tpl, media, song: media.at(-1), aspect: '9:16' });
    const r = retentionReport(P);
    assert.ok(r.hookAt !== null && r.hookAt <= 1, `${id} hook at ${r.hookAt}`);
    assert.equal(gapsOf(P).length, 0, `${id} dead stretches`);
    assert.ok(r.score >= 85, `${id} retention ${r.score} ${r.issues}`);
    if (id === 'rt-curiosity') assert.ok(r.openLoop && P.text.some((t) => t.openLoop && t.text.includes('drop')), 'open loop');
    if (id === 'rt-loop') { assert.ok(r.loop, 'loop seam'); const v = P.video; assert.equal(v.at(-1).media, v[0].media); assert.ok(Math.abs(v.at(-1).out - v[0].in) < 1e-6); }
    assert.deepEqual(audit(P).filter((i) => i.bot === 'retention' && i.fix), [], `${id} retention bot leaves nothing`);
  }
  // long form is left alone
  const P = autoEdit({ template: TEMPLATES.find((t) => t.id === 'ds-performance'), media: [...takes(), longSong()], song: longSong(), aspect: '16:9' });
  assert.equal(P.retention, undefined);
});
