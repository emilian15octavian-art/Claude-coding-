// AS-4 Lyric Studio core tests: .lrc/.srt round trips, tap-to-time, nudges, waveform peaks, lines checked against the
// band's sheets. Run: node tests/lyric.test.mjs (deterministic, no browser).
import fs from 'node:fs';
import { toLrc, fromLrc, toSrt, fromSrt, toRows, applyTaps, nudge, peaks, offSheet, fromRows, detectFormat } from '../public/admin/lyric-core.mjs';

let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log(`BAD ${m}`); } };
const hooks = JSON.parse(fs.readFileSync(new URL('../content-lyrics/hooks.json', import.meta.url), 'utf8'));
for (const song of Object.keys(hooks).filter((k) => !k.startsWith('_'))) {
  const h = hooks[song], sheet = fs.readFileSync(new URL(`../content-lyrics/${song}.txt`, import.meta.url), 'utf8');
  const lines = h.lines.map((text, i) => ({ t: +(h.lineStarts?.[i] ?? i * 2.5).toFixed(2), text }));
  ok(offSheet(lines, sheet).length === 0, `${song}: hooks.json lines are not all on the band's sheet`);
  const lrc = fromLrc(toLrc(lines, { title: song }));
  ok(lrc.length === lines.length && lrc.every((l, i) => l.text === lines[i].text && Math.abs(l.t - lines[i].t) < 0.011), `${song}: .lrc round trip changed text or time`);
  const srt = fromSrt(toSrt(lines));
  ok(srt.length === lines.length && srt.every((l, i) => l.text === lines[i].text && Math.abs(l.t - lines[i].t) < 0.002), `${song}: .srt round trip changed text or time`);
  ok(toRows(lines).split('\n').length === lines.length && /^\d+\.\d{2} \| /.test(toRows(lines)), `${song}: Hook Reel rows format`);
}
ok(offSheet([{ t: 0, text: 'a line nobody wrote' }], fs.readFileSync(new URL('../content-lyrics/killer-maze.txt', import.meta.url), 'utf8')).length === 1, 'an invented line must be flagged as off-sheet');
// enhanced lrc with word stamps
const enh = fromLrc('[00:01.00]<00:01.00>Cutting <00:01.40>winds <00:01.90>approaching\n[00:04.50]Take a right or left for nothing');
ok(enh.length === 2 && enh[0].words?.length === 3 && enh[0].text === 'Cutting winds approaching' && Math.abs(enh[0].words[1].t - 1.4) < 1e-9, 'enhanced .lrc word stamps');
ok(fromLrc('[00:10.00][01:10.00]Repeat chorus').length === 2, 'one .lrc line with two stamps = two lines');
ok(fromLrc('no stamps here\n[ar:x]').length === 0, '.lrc without timed lines gives nothing');
// taps and nudges
const taps = applyTaps(['a', 'b', 'c'], [0.804, 4.9, undefined]);
ok(taps.length === 2 && taps[0].t === 0.8 && taps[1].t === 4.9, 'tap-to-time rounds to 10 ms and skips untapped lines');
const base = [{ t: 1, text: 'a' }, { t: 2, text: 'b' }, { t: 3, text: 'c' }];
ok(nudge(base, 1, 50)[1].t === 2.05, 'nudge +50 ms');
ok(nudge(base, 1, 5000)[1].t < 3, 'a nudge never pushes a line past the next one');
ok(nudge(base, 0, -5000)[0].t === 0, 'a nudge never goes below 0');
ok(nudge(base, 1, 500, { ripple: true }).map((l) => l.t).join() === '1,2.5,3.5', 'ripple nudge moves every following line');
// peaks
const s = new Float32Array(1000); s[10] = -0.9; s[990] = 0.5;
const p = peaks(s, 10);
ok(p.length === 10 && Math.abs(p[0] - 0.9) < 1e-6 && Math.abs(p[9] - 0.5) < 1e-6 && p[5] === 0, 'waveform peaks per bucket');
// fromRows / detectFormat: the Hook Reel rows round-trip and pasted formats are recognised
{
  const l = fromRows('# hook\n4.9 | Take a right or left for nothing\n0.8 | Cutting winds approaching\nnot a row\n2,5 | comma decimal');
  ok(l.map((x) => x.t).join() === '0.8,2.5,4.9', 'fromRows sorts and reads comma decimals');
  ok(l[0].text === 'Cutting winds approaching', 'fromRows keeps the text');
  ok(toRows(l).split('\n')[0] === '0.80 | Cutting winds approaching', 'rows round-trip');
  ok(detectFormat('[00:01.20]line') === 'lrc' && detectFormat('1\n00:00:01,000 --> 00:00:02,000\nline') === 'srt', 'detect lrc/srt');
  ok(detectFormat('1.2 | line') === 'rows' && detectFormat('just words\nmore words') === 'plain', 'detect rows/plain');
  ok(fromRows('').length === 0, 'empty rows');
}

console.log(`${bad ? '❌' : '✅'} lyric studio: ${n - bad}/${n} checks passed`);
process.exit(bad ? 1 : 0);
