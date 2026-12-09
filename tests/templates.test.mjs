// AS-3 tests: every music template builds a timeline the VID validator accepts, in every aspect, with lyrics taken
// verbatim from the band's sheets, cuts locked to the beat as the template promises, and lengths that add up.
// Run: node tests/templates.test.mjs (deterministic, no browser, no network).
import fs from 'node:fs';
import { TEMPLATES, ASPECTS, build, variants, beatShare } from '../public/admin/templates-core.mjs';
import { validate } from '../worker/timeline.js';

const hooks = JSON.parse(fs.readFileSync(new URL('../content-lyrics/hooks.json', import.meta.url), 'utf8'));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9ăâîșțşţ ]/g, '').replace(/\s+/g, ' ').trim();
let bad = 0, n = 0;
const ok = (cond, msg) => { n++; if (!cond) { bad++; console.log(`BAD ${msg}`); } };

for (const song of ['killer-maze', 'cornucopium']) {
  const h = hooks[song];
  if (!h) { ok(false, `hooks.json has no ${song}`); continue; }
  const sheet = norm(fs.readFileSync(new URL(`../content-lyrics/${song}.txt`, import.meta.url), 'utf8'));
  const bpm = song === 'killer-maze' ? 161.5 : 99.4;              // measured in research/video-study (brain repo)
  const beats = Array.from({ length: 400 }, (_, i) => +(i * 60 / bpm).toFixed(3));
  const input = {
    song, master: { drive: h.driveId || 'driveIdForTests000', duration: 240 }, hook: { at: h.at, dur: h.dur, lines: h.lines, words: h.words || [] }, beats,
    clips: [
      { url: 'drive://perfTakeA0000000000', kind: 'raw', syncOffset: 1.284, duration: 240 },
      { url: 'drive://brollRooftop000000000', kind: 'broll', duration: 30 },
      { url: 'local://photos/promo-01.jpg', kind: 'still' },
      { url: 'drive://perfTakeB0000000000', kind: 'raw', syncOffset: 0.42, duration: 240 },
    ],
    date: '10 DEC',
  };
  for (const T of TEMPLATES) for (const aspect of Object.keys(ASPECTS)) {
    const tag = `${song} ${T.id} ${aspect}`;
    let doc;
    try { doc = build(T.id, { ...input, aspect }); } catch (e) { ok(false, `${tag}: build threw ${e.message}`); continue; }
    const v = validate(doc);
    ok(v.ok, `${tag}: validator refused: ${v.errors.slice(0, 3).join(' | ')}`);
    const meta = doc.metadata.bd316;
    ok(meta.template === T.id, `${tag}: metadata.bd316.template`);
    ok(meta.canvas.w === ASPECTS[aspect][0] && meta.canvas.h === ASPECTS[aspect][1], `${tag}: canvas matches the aspect`);
    const fps = meta.canvas.fps, len = meta.sections[0].end;
    const total = (name) => (doc.tracks.children.find((t) => t.name.startsWith(name))?.children || []).reduce((a, c) => a + c.source_range.duration.value, 0);
    ok(Math.abs(total('V1') - Math.round(len * fps)) <= doc.tracks.children[0].children.length, `${tag}: V1 length ${total('V1')} ≠ ${Math.round(len * fps)} frames`);
    ok(Math.abs(total('A1') - Math.round(len * fps)) <= 1, `${tag}: master audio length`);
    if (T.kind === 'video' && T.beatLock) ok(beatShare(doc) >= T.beatLock - 0.01, `${tag}: only ${(beatShare(doc) * 100).toFixed(0)} % of cuts on the beat (needs ${T.beatLock * 100} %)`);
    const t1 = doc.tracks.children.find((t) => t.name.startsWith('T1'));
    if (T.lyrics !== 'none') {
      ok(t1 && t1.children.some((c) => c.OTIO_SCHEMA === 'Clip.1'), `${tag}: no lyric titles`);
      for (const c of t1?.children || []) if (c.OTIO_SCHEMA === 'Clip.1') ok(sheet.includes(norm(c.metadata.bd316.text)), `${tag}: lyric "${c.metadata.bd316.text}" is not on the band's sheet`);
    } else ok(!t1, `${tag}: template without lyrics has a T1 track`);
    if (T.layout === 'split') ok(doc.tracks.children.some((t) => t.name.startsWith('V2')), `${tag}: split layout has no second screen`);
    ok(!JSON.stringify(doc).includes('spotify'), `${tag}: Spotify link (band rule)`);
  }
  const vs = variants({ ...input, aspect: '9:16' });
  ok(vs.length === 3 && new Set(vs.map((d) => JSON.stringify(d.tracks))).size === 3, `${song}: A/B generator did not give 3 distinct treatments`);
  ok(vs.every((d) => validate(d).ok), `${song}: an A/B variant fails validation`);
}
let threw = false; try { build('hook-first-drop', { song: 'killer-maze', master: { drive: 'x0000000000', duration: 60 }, hook: { at: 0, lines: [] }, beats: [], clips: [] }); } catch { threw = true; }
ok(threw, 'building without clips must ask for clips instead of producing an empty video');
ok(TEMPLATES.length >= 11 && new Set(TEMPLATES.map((t) => t.id)).size === TEMPLATES.length, 'at least 11 distinct templates');
console.log(`${bad ? '❌' : '✅'} templates: ${n - bad}/${n} checks passed`);
process.exit(bad ? 1 : 0);
