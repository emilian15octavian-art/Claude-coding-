// Template Lab: invents new edit templates from a recipe space (pacing x transitions x effects x
// Look Arc x Pro title x SFX level x hook idea), so there is always something new to try.
// Seeded: the same seed gives the same template (shareable, testable). "More like this" keeps the
// template's identity and changes two ingredients. Everything it outputs is a normal template.
import { ARCS } from './lookarc.js';
import { PRO_TITLES } from './protitles.js';

// mulberry32: neighbouring seeds give unrelated sequences (a plain LCG made every 'surprise' alike)
export function rng(seed) { let a = (seed >>> 0) ^ 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

export const PACES = [
  { id: 'slow', name: 'Slow burn', beats: 8, phases: { intro: 8, verse: 8, chorus: 4, drop: 2, solo: 4, break: 8, outro: 8 } },
  { id: 'story', name: 'Story', beats: 4, phases: { intro: 8, verse: 4, chorus: 2, drop: 2, solo: 2, break: 8, outro: 8 } },
  { id: 'punchy', name: 'Punchy', beats: 2, phases: { intro: 4, verse: 2, chorus: 1, drop: 1, solo: 2, break: 4, outro: 4 } },
  { id: 'hyper', name: 'Hyper', beats: 1, phases: { intro: 2, verse: 1, chorus: 1, drop: 1, solo: 1, break: 2, outro: 2 } },
];
export const TR_SETS = [
  { id: 'hard', name: 'hard cuts', tr: ['cut', 'cut', 'flash'] },
  { id: 'whip', name: 'whip + zoom', tr: ['whip', 'zoom', 'cut'] },
  { id: 'glitch', name: 'glitch cuts', tr: ['glitch', 'cut', 'glitch'] },
  { id: 'film', name: 'film dissolves', tr: ['dissolve', 'black', 'cut'] },
  { id: 'slide', name: 'slides', tr: ['slide', 'cut', 'slide'] },
  { id: 'spin', name: 'spin + blur', tr: ['spin', 'blur', 'cut'] },
  { id: 'flashy', name: 'white flashes', tr: ['flash', 'white', 'cut'] },
];
export const FX_SETS = [
  { id: 'punch', name: 'zoom punches', fx: ['punch'] },
  { id: 'shake', name: 'kick shakes', fx: ['shake', 'punch'] },
  { id: 'rgb', name: 'RGB split + glitch', fx: ['rgb', 'glitch'] },
  { id: 'strobe', name: 'strobe on drops', fx: ['flash', 'strobe'] },
  { id: 'cinema', name: 'push-ins + vignette', fx: ['push', 'vignette'] },
  { id: 'glow', name: 'glow + grain', fx: ['glow', 'grain'] },
  { id: 'poster', name: 'solarize hits', fx: ['poster', 'flash'] },
  { id: 'vhs', name: 'VHS + grain', fx: ['vhs', 'grain'] },
];
const ZOOMS = ['push', 'punch', 'none', 'kenburns'];
const SPEEDS = [1, 1, 'ramp', 0.5];
const LEVELS = ['subtle', 'normal', 'heavy'];
const LENS = [15, 20, 30, 45];

// Hook ideas: formulas that fit a music band (edit them; they must stay true for your post).
export const HOOK_IDEAS = [
  'POV: you pressed play by accident', 'Wait for the breakdown', 'This riff took us a year', 'Headphones on. Trust me.',
  'Rate this drop 1-10', 'The part everyone replays', 'Made after our day jobs', 'Romanian Christian metal. Yes, really.',
  'Turn it up before the chorus', 'When the verse finally breaks', 'Faith doesn\'t have to whisper', 'You weren\'t ready for 0:07',
  'Which part hits hardest?', 'Play this in the car tonight', 'From a voice memo to this', 'Your playlist needed this',
  'Loud prayer, part 1', 'Duet with this riff', 'Stitch this with your reaction', 'Save this for the gym',
];
const ADJ = ['Crimson', 'Velvet', 'Iron', 'Neon', 'Holy', 'Midnight', 'Static', 'Golden', 'Burning', 'Silent', 'Electric', 'Broken', 'Hollow', 'Wild'];
const NOUN = ['Riot', 'Storm', 'Psalm', 'Pulse', 'Echo', 'Engine', 'Signal', 'Halo', 'Tide', 'Ritual', 'Fracture', 'Anthem', 'Spark', 'Vow'];
const COLORS = [['#e5383b', '#120018'], ['#00e5ff', '#0a0020'], ['#ffd166', '#1a0a00'], ['#ff4fd8', '#100010'], ['#5ff0d0', '#3a0a4a'], ['#ffffff', '#111111']];

/** Plain-words summary of a recipe (shown on the card). */
export function describe(rc) {
  const f = (arr, id) => arr.find((x) => x.id === id)?.name || id;
  return `${f(PACES, rc.pace)} pacing, ${f(TR_SETS, rc.tr)}, ${f(FX_SETS, rc.fx)}, ${ARCS[rc.arc]?.name || rc.arc} look arc, "${PRO_TITLES[rc.pro]?.name}" title, ${rc.level} SFX.`;
}
/** One template from a seed. opts: {aspect, mood ('hype'|'film'|'clean'...), long:boolean}. */
export function generateTemplate(seed, opts = {}) {
  const r = rng(seed);
  const pace = opts.long ? pick(r, PACES.slice(0, 2)) : pick(r, PACES);
  const trs = pick(r, TR_SETS), fxs = pick(r, FX_SETS); const arcIds = Object.keys(ARCS).filter((a) => a !== 'clean');
  const arc = opts.arc || pick(r, arcIds); const proIdx = Math.floor(r() * PRO_TITLES.length);
  const level = opts.long ? 'subtle' : pick(r, LEVELS); const zoom = pick(r, ZOOMS); const speed = pace.id === 'hyper' ? 1 : pick(r, SPEEDS);
  const hook = pick(r, HOOK_IDEAS); const name = `${pick(r, ADJ)} ${pick(r, NOUN)}`; const color = pick(r, COLORS);
  const phases = Object.fromEntries(Object.entries(pace.phases).map(([k, b]) => [k, { beats: b, role: ['intro', 'break', 'outro'].includes(k) ? 'broll' : 'perf', broll: ['intro', 'break', 'outro'].includes(k) ? 0.8 : 0.2, tr: trs.tr, fx: ['chorus', 'drop', 'solo'].includes(k) ? fxs.fx : fxs.fx.filter((f) => ['push', 'vignette', 'grain', 'glow'].includes(f)) }]));
  const maxLen = opts.long ? 900 : pick(r, LENS);
  return {
    id: `lab-${seed}`, seed, lab: true, name, cat: ['lab'], aspect: opts.aspect || (opts.long ? '16:9' : '9:16'), clips: '3-30',
    desc: describe({ pace: pace.id, tr: trs.id, fx: fxs.id, arc, pro: proIdx, level }),
    beats: pace.beats, phases, fx: fxs.fx, tr: trs.tr, filter: 'none', filterAmt: 1, speed, zoom, energyCuts: true,
    maxLen, fullSong: !!opts.long, pickSection: pick(r, ['chorus', 'chorus', 'drop', 'verse']),
    lookArc: arc, sfxArc: level, proTitle: proIdx, text: { style: pick(r, ['hook', 'bd-hook', 'glitch', 'neon']), text: hook, at: 0, dur: 2.5 },
    chapters: !!opts.long, lyricStyle: pick(r, ['lyric', 'bd-lyric']), sfx: {}, color,
    recipe: { pace: pace.id, tr: trs.id, fx: fxs.id, arc, pro: proIdx, level, zoom, speed: String(speed), hook },
  };
}

/** "More like this": same name and two ingredients changed (deterministic from n). */
export function mutate(t, n = 1) {
  const base = t.seed || 1; const r = rng(base * 97 + n);
  const fresh = generateTemplate(base * 1000 + n, { aspect: t.aspect, long: t.fullSong });
  const keys = ['pace', 'tr', 'fx', 'arc', 'pro', 'level', 'zoom', 'hook'];
  const change = new Set([pick(r, keys), pick(r, keys)]);
  const out = { ...t, id: `${t.id}-v${n}`, seed: base * 1000 + n, recipe: { ...t.recipe } };
  if (change.has('pace')) Object.assign(out, { beats: fresh.beats, phases: fresh.phases }), (out.recipe.pace = fresh.recipe.pace);
  if (change.has('tr')) Object.assign(out, { tr: fresh.tr }), (out.recipe.tr = fresh.recipe.tr), (out.phases = Object.fromEntries(Object.entries(out.phases).map(([k, ph]) => [k, { ...ph, tr: fresh.tr }])));
  if (change.has('fx')) Object.assign(out, { fx: fresh.fx }), (out.recipe.fx = fresh.recipe.fx);
  if (change.has('arc')) Object.assign(out, { lookArc: fresh.lookArc }), (out.recipe.arc = fresh.recipe.arc);
  if (change.has('pro')) Object.assign(out, { proTitle: fresh.proTitle }), (out.recipe.pro = fresh.recipe.pro);
  if (change.has('level')) Object.assign(out, { sfxArc: fresh.sfxArc }), (out.recipe.level = fresh.recipe.level);
  if (change.has('zoom')) Object.assign(out, { zoom: fresh.zoom }), (out.recipe.zoom = fresh.recipe.zoom);
  if (change.has('hook')) Object.assign(out, { text: fresh.text }), (out.recipe.hook = fresh.recipe.hook);
  out.name = `${t.name.replace(/ v\d+$/, '')} v${n + 1}`; out.changed = [...change];
  out.desc = `New ${[...change].join(' + ')}: ${describe(out.recipe)}`;
  return out;
}

/** n ideas at once, all different (seeds from a base). */
export const surprise = (base, n = 6, opts = {}) => Array.from({ length: n }, (_, i) => generateTemplate(base + i * 7919, opts));
