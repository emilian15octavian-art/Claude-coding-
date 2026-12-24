import { layout, clipDur } from './timeline.js';
// Look Arc: the grade follows the song. Each song section gets a mood (intro moody, verse cinema,
// chorus hype, break memory...) and every clip in it takes a LUT of that mood from the packs you
// have (Drive "All LUT Packs" via PC or phone import) or from the built-in looks. Drops get a
// one-beat thermal/infrared flash. Log packs ("Vintage LUTS (log)") only go on log footage.

// pack/name -> mood (first match wins)
const MOODS = [
  ['flash', /thermal|infrared|negative|x.?ray/i],
  ['hype', /cyber|neon|led|rgb|toxic|crimson|matrix/i],
  ['cinema', /nolan/i],
  ['moody', /tokyo/i],
  ['memory', /retro|vintage|sixties|60s|70s|80s|sepia|faded|icy|fade\b|film/i],
  ['moody', /urban|moody|dubai|night|dark|noir|bleach|midnight/i],
  ['cinema', /imdb|movie|cinematic|allround|teal|orange|blockbuster|vendetta/i],
  ['clean', /luxury|lifestyle|corporate|portrait|city|crisp|clean|pop|vibrant|fitness|gold|warm/i],
];
export const moodOf = (l) => (MOODS.find(([, re]) => re.test(`${l.pack || ''} ${l.name || ''} ${l.id || ''}`)) || ['cinema'])[0];
export const isLogLut = (l) => /\blog\b|\(log\)|slog|clog|vlog|log.?to/i.test(`${l.pack || ''} ${l.name || ''}`);

// built-in looks by mood (fallbacks when no pack covers a mood)
const BUILTIN = { flash: ['thermal'], hype: ['cyber', 'neon'], memory: ['vintage', 'faded'], moody: ['bd-night', 'moody', 'noir-red'], cinema: ['teal-orange', 'bd-teal'], clean: ['clean', 'luxury'] };

// arc presets: section label -> mood
export const ARCS = {
  signature: { name: 'BD316 Signature', intro: 'moody', verse: 'cinema', chorus: 'hype', drop: 'hype', solo: 'hype', break: 'memory', outro: 'moody', flash: true },
  film: { name: 'Film', intro: 'memory', verse: 'cinema', chorus: 'cinema', drop: 'moody', solo: 'cinema', break: 'memory', outro: 'memory', flash: false },
  cyber: { name: 'Cyber', intro: 'moody', verse: 'hype', chorus: 'hype', drop: 'flash', solo: 'hype', break: 'moody', outro: 'moody', flash: true },
  clean: { name: 'Clean / talk', intro: 'clean', verse: 'clean', chorus: 'clean', drop: 'clean', solo: 'clean', break: 'clean', outro: 'clean', flash: false },
  vintage: { name: 'Throwback', intro: 'memory', verse: 'memory', chorus: 'cinema', drop: 'hype', solo: 'memory', break: 'memory', outro: 'memory', flash: false },
};

/** Section at song time t. */
const sectionAt = (an, t) => an?.sections?.find((s) => t >= s.start && t < s.end) || { label: 'verse', start: 0 };
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Grade every clip of project p by song section.
 * luts: [{id, name, pack}] user packs (PC / phone); an: song analysis; win: song window.
 * Returns a summary {sections:[{label, mood, lut}], flashes} for the UI and tests.
 */
export function applyLookArc(p, { an, win = { start: 0 }, luts = [], arc = 'signature', amt = 0.85, seed = 1 } = {}) {
  const A = ARCS[arc] || ARCS.signature; const logMedia = (c) => !!p.media[c.media]?.log;
  const pool = (mood, log) => {
    const mine = luts.filter((l) => moodOf(l) === mood && isLogLut(l) === log);
    return mine.length ? mine.map((l) => l.id) : log ? [] : BUILTIN[mood] || ['none'];
  };
  const chosen = new Map(); const summary = { sections: [], flashes: 0 };
  const L = layout(p);
  for (const [i, c] of p.video.entries()) {
    const d = clipDur(c);
    const songT = (win.start || 0) + L.starts[i]; const sec = sectionAt(an, songT); const mood = A[sec.label] || A.verse;
    const log = logMedia(c); const key = `${sec.label}|${log}`;
    if (!chosen.has(key)) {
      const ids = pool(mood, log).length ? pool(mood, log) : pool(mood, false);
      const id = ids[hash(`${seed}${sec.label}`) % ids.length];
      chosen.set(key, id); summary.sections.push({ label: sec.label, mood, lut: id });
    }
    let id = chosen.get(key), a = amt;
    // drops: every 4th clip flashes the thermal look for its (one-beat) length
    if (A.flash && ['drop', 'chorus'].includes(sec.label) && i % 4 === 2 && d < 1.2) {
      const fl = pool('flash', false); if (fl.length) { id = fl[hash(`${seed}f${i}`) % fl.length]; a = 0.75; summary.flashes++; }
    }
    if (c.filter?.locked) continue;
    // dark stage shots: a moody/cinema LUT on top crushes them to black, so grade them lighter
    const m = p.media[c.media]; const sm = (m?.samples || []).filter((x) => x.t >= (c.in || 0) - 0.01 && x.t <= (c.out ?? 1e9) + 0.01);
    const bright = sm.length ? sm.reduce((s, x) => s + (x.bright || 0), 0) / sm.length : 1;
    if (bright < 0.1 && a > 0.5) a = +Math.max(0.35, a * (0.35 + bright * 4)).toFixed(2);
    c.filter = { id, amt: a, arc: true };
  }
  p.filter = { id: 'none', amt: 1 }; p.lookArc = arc;
  return summary;
}
