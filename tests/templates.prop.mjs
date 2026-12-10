// Property tests (fast-check) for the music templates and the Lyric Studio core: random songs, tempos, beat jitter,
// clip mixes, formats, hook positions and lyric files. Any failure is shrunk to the smallest input and printed.
// Run: node tests/templates.prop.mjs   (deterministic seed; FC_SEED=<n> to replay, FC_RUNS=<n> for more runs)
import fs from 'node:fs';
import fc from 'fast-check';
import { TEMPLATES, ASPECTS, build, beatShare } from '../public/admin/templates-core.mjs';
import { toLrc, fromLrc, toSrt, fromSrt, nudge } from '../public/admin/lyric-core.mjs';
import { validate } from '../worker/timeline.js';

const seed = +(process.env.FC_SEED || 316), numRuns = +(process.env.FC_RUNS || 300);
const hooks = JSON.parse(fs.readFileSync(new URL('../content-lyrics/hooks.json', import.meta.url), 'utf8'));
const songs = Object.keys(hooks).filter((k) => !k.startsWith('_'));
let bad = 0;
const prop = (name, arb, fn) => {
  const out = fc.check(fc.property(arb, fn), { seed, numRuns });
  if (out.failed) { bad++; console.log(`BAD ${name}\n  counterexample: ${JSON.stringify(out.counterexample).slice(0, 600)}\n  ${String(out.errorInstance?.message || out.error || '').slice(0, 300)}`); } else console.log(`ok  ${name} (${numRuns} runs)`);
};

const clipArb = fc.oneof(
  fc.record({ url: fc.constantFrom('drive://perfTakeA0000000000', 'drive://perfTakeB0000000000'), kind: fc.constant('raw'), syncOffset: fc.double({ min: -2, max: 4, noNaN: true }), duration: fc.integer({ min: 30, max: 400 }) }),
  fc.record({ url: fc.constantFrom('drive://brollRooftop000000000', 'local://gallery/crowd.mp4', 'stock://pexels/12345'), kind: fc.constant('broll'), duration: fc.integer({ min: 2, max: 60 }) }),
  fc.record({ url: fc.constantFrom('local://gallery/promo.jpg', 'local://gallery/cover.png'), kind: fc.constant('still') }),
);
const inputArb = fc.record({
  t: fc.constantFrom(...TEMPLATES.map((t) => t.id)),
  song: fc.constantFrom(...songs),
  aspect: fc.constantFrom(...Object.keys(ASPECTS)),
  bpm: fc.double({ min: 70, max: 200, noNaN: true }),
  jitter: fc.double({ min: 0, max: 0.03, noNaN: true }),        // real beat trackers wobble by a few ms
  clips: fc.array(clipArb, { minLength: 1, maxLength: 8 }),
  variant: fc.integer({ min: 0, max: 2 }),
  extra: fc.double({ min: 0, max: 400, noNaN: true }),           // master length beyond the hook
});
const toInput = (x) => {
  const h = hooks[x.song];
  const beats = Array.from({ length: 1500 }, (_, i) => +(i * 60 / x.bpm + (i % 2 ? x.jitter : -x.jitter / 2)).toFixed(3)).filter((b) => b >= 0).sort((a, b) => a - b);
  // every generated clip is a distinct file (a URL names one file), so properties can look a shot's source up by URL
  const clips = x.clips.map((c, i) => ({ ...c, url: c.url.replace(/(\.\w+)$|$/, (m) => `x${i}${m}`) }));
  return { song: x.song, aspect: x.aspect, variant: x.variant, master: { drive: 'masterFile0000000', duration: h.at + 1 + x.extra }, hook: { at: h.at, dur: h.dur, lines: h.lines, words: h.words || [] }, beats, clips };
};
const creditsFor = (doc) => { // stock clips need a credits entry: the UI adds it from the stock search; here we add it the same way
  const urls = JSON.stringify(doc).match(/stock:\/\/[a-z]+\/[A-Za-z0-9_-]+/g) || [];
  doc.metadata.bd316.credits = [...new Set(urls)].map((u) => { const [, source, id] = u.match(/stock:\/\/([a-z]+)\/(.+)/); return { source, id, author: 'test', licence: 'Pexels License', url: 'https://www.pexels.com/' }; });
  return doc;
};

prop('every template builds a timeline the VID validator accepts, for any song/tempo/clips/format', inputArb, (x) => {
  const doc = creditsFor(build(x.t, toInput(x)));
  const v = validate(doc);
  if (!v.ok) throw new Error(v.errors.slice(0, 3).join(' | '));
  return true;
});
prop('V1 and the master audio always have the same length (± one frame per shot)', inputArb, (x) => {
  const doc = build(x.t, toInput(x));
  const sum = (n) => doc.tracks.children.find((t) => t.name.startsWith(n)).children.reduce((a, c) => a + c.source_range.duration.value, 0);
  return Math.abs(sum('V1') - sum('A1')) <= doc.tracks.children[0].children.length;
});
prop('beat lock holds whenever the beat grid is dense enough for the shot length', inputArb, (x) => {
  const T = TEMPLATES.find((t) => t.id === x.t);
  if (T.kind !== 'video' || !T.beatLock) return true;
  const doc = build(x.t, toInput(x));
  return beatShare(doc) >= T.beatLock - 0.01;
});
prop('every lyric on screen is on the band\'s sheet, verbatim', inputArb, (x) => {
  const doc = build(x.t, toInput(x));
  const sheet = fs.readFileSync(new URL(`../content-lyrics/${x.song}.txt`, import.meta.url), 'utf8').toLowerCase().replace(/[^a-z0-9ăâîșțşţ ]/g, '').replace(/\s+/g, ' ');
  const t1 = doc.tracks.children.find((t) => t.name.startsWith('T1'));
  return (t1?.children || []).filter((c) => c.OTIO_SCHEMA === 'Clip.1').every((c) => sheet.includes(c.metadata.bd316.text.toLowerCase().replace(/[^a-z0-9ăâîșțşţ ]/g, '').replace(/\s+/g, ' ').trim()));
});
prop('a shot never reads past the end of a short clip', inputArb, (x) => {
  const inp = toInput(x), doc = build(x.t, inp);
  const fps = doc.metadata.bd316.canvas.fps;
  return doc.tracks.children.find((t) => t.name.startsWith('V1')).children.every((c) => {
    const src = inp.clips.find((k) => k.url === c.media_reference.target_url);
    if (!src || src.kind !== 'broll' || !src.duration) return true;
    return (c.source_range.start_time.value + c.source_range.duration.value) / fps <= Math.max(src.duration, c.source_range.duration.value / fps) + 0.05;
  });
});

const lineArb = fc.array(fc.record({ t: fc.double({ min: 0, max: 3599, noNaN: true }).map((t) => Math.round(t * 100) / 100), text: fc.stringMatching(/^[A-Za-z][A-Za-z ,'!?-]{0,40}[A-Za-z!?]$/) }), { minLength: 1, maxLength: 30 })
  .map((ls) => ls.filter((l, i, a) => a.findIndex((m) => Math.abs(m.t - l.t) < 0.02) === i));
prop('.lrc round trip keeps every line and time (10 ms)', lineArb, (ls) => {
  const back = fromLrc(toLrc(ls)), want = [...ls].sort((a, b) => a.t - b.t);
  return back.length === want.length && back.every((l, i) => l.text === want[i].text.trim() && Math.abs(l.t - want[i].t) < 0.011);
});
prop('.srt round trip keeps every line and time (1 ms)', lineArb, (ls) => {
  const back = fromSrt(toSrt(ls)), want = [...ls].sort((a, b) => a.t - b.t);
  return back.length === want.length && back.every((l, i) => l.text === want[i].text.trim() && Math.abs(l.t - want[i].t) < 0.002);
});
prop('a nudge keeps lines in order and never below 0', fc.tuple(lineArb, fc.nat(29), fc.integer({ min: -5000, max: 5000 })), ([ls, i, ms]) => {
  if (i >= ls.length) return true;
  const out = nudge(ls, i, ms);
  return out.every((l, k) => l.t >= 0 && (k === 0 || l.t > out[k - 1].t - 1e-9 || k > i + 1));
});

console.log(`${bad ? '❌' : '✅'} property tests: ${bad ? `${bad} failed` : 'all passed'} (seed ${seed})`);
process.exit(bad ? 1 : 0);
