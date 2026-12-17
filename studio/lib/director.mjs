// Auto-Director: drop media -> classify (short / long / music video) -> analysed Edit Graph.
import path from 'node:path';
import { probe, sceneCuts, silences, colorStats, audioEnergy } from './probe.mjs';
import { analyzeMusic } from './audio.mjs';
import { emptyGraph, validate, clipDur, placeSfx, timelineDuration } from './graph.mjs';
import { keywords } from './lyrics.mjs';
import { round, clamp, id } from './util.mjs';
import { ARCS, moodOf, isLogLut } from '../public/cut/lookarc.js';

/** Decide the mode from what was dropped. Explicit choice always wins. */
export function classify({ videos, images, music, totalVideo, speechy, mainAspect }, override) {
  if (override) return { mode: override, why: 'chosen by you' };
  if (music && music.duration >= 90 && (videos.length || images.length)) return { mode: 'mv', why: `song ${Math.round(music.duration)} s + visuals → full music video` };
  if (music) return { mode: 'short', why: 'song + visuals, under 90 s → beat-synced short' };
  if (totalVideo > 180 && (speechy || mainAspect >= 1)) return { mode: 'long', why: `${Math.round(totalVideo / 60)} min of ${speechy ? 'speech' : 'footage'} → long-form cut` };
  return { mode: 'short', why: totalVideo > 60 ? 'long clip → auto-clipped vertical short' : 'short clip → vertical short' };
}

/** LUT recommendation: score each LUT's fingerprint against a target look from mood + footage. */
export function recommendLut(registry, { energy = 0.5, bpm = 120, looksLog = false, palette = null, prefer = [] } = {}) {
  const luts = registry?.luts || [];
  if (!luts.length) return null;
  const target = palette
    ? { warmth: palette.warmth, saturation: palette.saturation, contrast: palette.contrast }
    : { warmth: energy > 0.6 ? -0.02 : 0.05, saturation: energy > 0.6 ? 1.1 : 0.9, contrast: 1 + energy * 0.35 };
  const packBoost = (l) => {
    const p = `${l.pack} ${l.name}`.toLowerCase();
    let b = prefer.some((x) => p.includes(x.toLowerCase())) ? 0.6 : 0;
    const logLut = /\blog\b/.test(p) || l.fp.tags.includes('log-input');
    if (looksLog) b += logLut ? 0.8 : -0.3;
    else if (logLut) b -= 0.8; // never put a log LUT on Rec709 footage
    if (energy > 0.65 && bpm > 125 && /cyber|urban|moody|imdb|thermal/.test(p)) b += 0.25;
    if (energy < 0.45 && /cinematic|vintage|retro|luxury/.test(p)) b += 0.25;
    if (/corporate/.test(p)) b -= 0.2; // band brand: dark and heavy
    if (l.builtin) b -= 0.1; // prefer the user's own packs once synced
    return b;
  };
  let best = null, bestScore = -Infinity;
  for (const l of luts) {
    const f = l.fp; if (!f) continue;
    const d = Math.abs(f.warmth - target.warmth) * 4 + Math.abs(f.saturation - target.saturation) * 1.5 + Math.abs(f.contrast - target.contrast) * 1.5 + Math.abs(f.brightness) * 2;
    const s = packBoost(l) - d;
    if (s > bestScore) { bestScore = s; best = l; }
  }
  return best;
}

/** Exposure + white balance correction applied before the LUT. */
export function autoBalance(cs) {
  if (!cs || !cs.samples) return null;
  return {
    brightness: round(clamp((0.45 - cs.yavg) * 0.5, -0.15, 0.15)),
    rs: round(clamp(-cs.castV * 2, -0.2, 0.2)), bs: round(clamp(-cs.castU * 2, -0.2, 0.2)),
    contrast: cs.looksLog ? 1 : round(clamp(1 + (0.75 - cs.range) * 0.4, 0.9, 1.2)),
  };
}

/** Best hook window: loudest + busiest stretch (audio energy per second + cut density). */
export function findHook(energy, cuts, len) {
  const n = energy.length; if (n <= len) return 0;
  let best = 0, bestScore = -1;
  for (let s = 0; s + len <= n; s++) {
    let e = 0; for (let i = s; i < s + len; i++) e += energy[i];
    const c = cuts.filter((t) => t >= s && t < s + len).length;
    const firstSec = energy[s] || 0; // strong first second = scroll stopper
    const score = e / len + 0.04 * c + 0.3 * firstSec;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}

/** Analyse every dropped file. */
export async function analyzeInputs(files, { onProgress } = {}) {
  const sources = {};
  let i = 0;
  for (const f of files) {
    const p = await probe(f.path);
    const sid = f.id || id(4);
    const src = { id: sid, path: f.path, name: f.name || path.basename(f.path), ...p, sync: !!f.sync, tags: keywords(f.name || path.basename(f.path), 5) };
    if (p.kind === 'video') {
      src.cuts = await sceneCuts(f.path, 0.3);
      if (p.hasAudio) { src.energy = await audioEnergy(f.path); src.silences = await silences(f.path); }
      src.color = await colorStats(f.path, { duration: p.duration });
    }
    if (p.kind === 'image') src.color = await colorStats(f.path);
    sources[sid] = src;
    onProgress?.(++i / (files.length + 1));
  }
  return sources;
}

/**
 * Build the edit. `opts`: {mode, outputs, musicId, words, template, title, registry, targetLen}
 */
export async function direct(sources, opts = {}) {
  const all = Object.values(sources);
  let music = opts.musicId ? sources[opts.musicId] : all.find((s) => s.kind === 'audio');
  const videos = all.filter((s) => s.kind === 'video'), images = all.filter((s) => s.kind === 'image');
  // a single long video with no separate song: treat its own soundtrack as the song only if asked
  if (!music && opts.useVideoAudioAsMusic && videos[0]?.hasAudio) music = videos[0];
  const totalVideo = videos.reduce((n, v) => n + v.duration, 0);
  const speechy = videos.some((v) => v.silences && v.silences.length >= 3);
  const main = videos[0] || images[0];
  const { mode, why } = classify({ videos, images, music, totalVideo, speechy, mainAspect: main ? main.w / Math.max(1, main.h) : 1 }, opts.mode);
  const g = emptyGraph(mode);
  g.id = opts.id || id(5);
  g.reason = why;
  for (const s of all) g.sources[s.id] = { kind: s.kind, path: s.path, name: s.name, duration: s.duration, w: s.w, h: s.h, hasAudio: s.hasAudio, sync: s.sync };
  if (opts.outputs?.length) g.outputs = opts.outputs;
  if (opts.template) g.meta.template = opts.template;

  if (music) {
    const external = opts.beatTracker ? await opts.beatTracker(music.path).catch(() => null) : null;
    const m = await analyzeMusic(music.path, { external });
    g.music = { source: music.id, offset: 0, ...m };
    if (opts.words?.length) g.words = opts.words;
  }
  if (mode === 'mv') buildMusicVideo(g, videos, images, opts);
  else if (mode === 'long') buildLong(g, videos, images, opts);
  else buildShort(g, videos, images, opts);

  // Grade: balance the main footage, then pick a LUT for the mood
  const cs = main?.color;
  g.grade.balance = autoBalance(cs);
  const energy = g.music ? avgEnergy(g) : 0.5;
  const lut = recommendLut(opts.registry, { energy, bpm: g.music?.bpm || 100, looksLog: !!cs?.looksLog, palette: opts.template?.palette, prefer: opts.preferPacks || [] });
  if (lut) { g.grade.lut = lut.id; g.grade.intensity = cs?.looksLog ? 1 : 0.8; g.grade.why = `${lut.pack} / ${lut.name}: ${lut.fp.tags.join(', ') || 'neutral'}`; }
  if (mode !== 'long') { g.grade.grain = 0.25; g.grade.vignette = 0.35; g.grade.glow = energy > 0.6 ? 0.25 : 0.1; }
  // music videos and long edits: the same Look Arc as the phone (a LUT mood per song section)
  if (g.music && mode !== 'short' && opts.lookArc !== false) lookArcPc(g, opts.registry, { arc: opts.lookArc || (mode === 'long' ? 'film' : 'signature'), looksLog: !!cs?.looksLog });
  layerSfx(g, opts.registry);
// Brand defaults: shorts open on a hook (best IG reach so far came from the plain identity line,
  // see .claude/memory/SESSIONS.md 16 Dec); long/MV open on the title. Every text is editable afterwards.
  const hook = opts.hook ?? (mode === 'short' ? 'No label. No budget. Heavy metal from Romania.' : '');
  if (hook) g.overlays.push({ type: 'hook', text: hook, start: 0, end: 2.8, anchor: 'top' });
  // opening card: a DaVinci title from your packs when there is one (its Fusion motion + accent bar)
  const proTitles = (opts.registry?.titles || []).filter((t) => t.anim && t.pro);
  if (opts.title && mode !== 'short' && proTitles.length) {
    const t = proTitles[[...String(opts.title)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % proTitles.length];
    g.overlays.push({ type: 'title', preset: 'pro', text: opts.title, sub: 'BLEEDING DEBTS 316', start: 0.3, end: mode === 'long' ? 5 : 4, motion: t.anim, pro: t.pro, from: `${t.pack} / ${t.name}` });
  } else if (opts.title && mode !== 'short') g.overlays.push({ type: 'title', text: opts.title, start: 0.2, end: mode === 'long' ? 5 : 3, preset: mode === 'long' ? 'lower-third' : 'movie-title' });
  else if (opts.title && !hook) g.overlays.push({ type: 'title', text: opts.title, start: 0.2, end: 2.4, preset: 'kinetic-pop' });
  return validate(g);
}

const avgEnergy = (g) => { const c = g.music.energyCurve || []; const off = g.music.offset || 0, d = timelineDuration(g) || g.music.duration; const s = c.slice(Math.floor(off * 4), Math.ceil((off + d) * 4)); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0.5; };

/** Shot pool: scene-cut segments of each video (or 3 s chunks), images as stills. */
function shotPool(videos, images, minLen = 0.6) {
  const pool = [];
  for (const v of videos) {
    if (v.sync) continue; // lip-sync performance takes are placed by time, not drawn from the pool
    const marks = [0, ...(v.cuts || []), v.duration].filter((t, i, a) => i === 0 || t - a[i - 1] > 0.2);
    for (let i = 0; i < marks.length - 1; i++) {
      for (let s = marks[i]; s < marks[i + 1] - minLen; s += 3) pool.push({ source: v.id, in: round(s), max: round(Math.min(marks[i + 1], s + 6) - s), image: false });
    }
  }
  for (const im of images) pool.push({ source: im.id, in: 0, max: 8, image: true });
  // interleave sources so neighbours differ
  const by = new Map(); for (const p of pool) { if (!by.has(p.source)) by.set(p.source, []); by.get(p.source).push(p); }
  const lists = [...by.values()], out = [];
  for (let i = 0; lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

const BEATS_PER_SHOT = { drop: 1, chorus: 2, solo: 2, verse: 4, intro: 8, break: 8, outro: 8 };

function beatSlots(g, from, to) {
  const beats = g.music.beats.filter((b) => b >= from && b < to);
  const slots = []; let i = 0;
  if (!beats.length || beats[0] > from + 0.05) beats.unshift(from);
  while (i < beats.length) {
    const t = beats[i];
    const sec = g.music.sections.find((s) => t >= s.start && t < s.end) || { label: 'verse' };
    let n = g.meta.template?.beatsPerShot?.[sec.label] || BEATS_PER_SHOT[sec.label] || 4;
    if (n === 1 && (beats[i + 1] - t) < 0.35) n = 2; // keep shots watchable at fast tempi
    const end = beats[i + n] ?? to;
    slots.push({ start: t, end: Math.min(end, to), section: sec.label });
    i += n;
  }
  return slots.filter((s) => s.end - s.start > 0.2);
}

function fillSlots(g, slots, videos, images, opts) {
  const pool = shotPool(videos, images);
  const syncs = videos.filter((v) => v.sync);
  const off = g.music?.offset || 0;
  let k = 0, n = 0;
  const brollFor = brollMatcher(g, pool);
  for (const sl of slots) {
    const len = sl.end - sl.start, tl = round(sl.start - off);
    const vocalSection = ['verse', 'chorus', 'drop'].includes(sl.section);
    let clip;
    // alternate performance (lip-sync) shots and B-roll in vocal sections
    if (syncs.length && vocalSection && n % 2 === 0) {
      const v = syncs[n / 2 % syncs.length | 0];
      const at = sl.start + (v.syncOffset || 0);
      if (at + len <= v.duration) clip = { source: v.id, in: round(at), out: round(at + len), role: 'performance' };
    }
    if (!clip && pool.length) {
      const shot = brollFor(sl) || pool[k++ % pool.length];
      const take = Math.min(len, shot.max);
      // a slot longer than the shot: slow the shot to fill it (never freeze)
      const speed = shot.image ? 1 : round(clamp(take / len, 0.5, 1), 3);
      clip = { source: shot.source, in: shot.in, out: round(shot.in + (shot.image ? len : len * speed)), speed, role: shot.image ? 'still' : 'broll' };
      if (shot.image) clip.fx = { kenBurns: n % 2 ? 'in' : 'out' };
    }
    if (!clip) continue;
    clip.id = `c${n}`; clip.start = tl; clip.section = sl.section; clip.fx ||= {};
    if (sl.section === 'drop' || sl.section === 'chorus') { clip.fx.zoomPunch = 0.1; if (g.music?.downbeats.some((d) => Math.abs(d - sl.start) < 0.05)) clip.fx.flash = true; }
    if (sl.section === 'drop') clip.fx.shake = 0.35;
    g.clips.push(clip); n++;
  }
  // slow-mo ramp into each drop (last clip before it)
  for (const s of g.music?.sections || []) {
    if (s.label !== 'drop') continue;
    const prev = [...g.clips].reverse().find((c) => c.start < s.start - off - 0.1 && g.sources[c.source].kind === 'video' && c.role === 'broll');
    if (prev && clipDur(prev) > 0.8) prev.ramp = { from: 1, to: 0.45, curve: 'ease' };
  }
  void opts;
}

/** Lyric-driven B-roll: lyric keywords at a slot -> a pool shot whose file name/tags match. */
function brollMatcher(g, pool) {
  if (!g.words?.length) return () => null;
  const used = new Set();
  return (sl) => {
    const text = g.words.filter((w) => w.start >= sl.start - 0.5 && w.start < sl.end).map((w) => w.w).join(' ');
    if (!text) return null;
    const kws = keywords(text, 3);
    const hit = pool.find((p, i) => !used.has(i) && kws.some((k) => (g.sources[p.source].name || '').toLowerCase().includes(k)));
    if (hit) { used.add(pool.indexOf(hit)); hit.why = `lyric "${kws.join(', ')}"`; }
    return hit || null;
  };
}

function buildMusicVideo(g, videos, images, opts) {
  const from = opts.range?.[0] || 0, to = opts.range?.[1] || g.music.duration;
  g.music.offset = from;
  fillSlots(g, beatSlots(g, from, to), videos, images, opts);
  g.captions = { style: 'karaoke', position: 'bottom', enabled: !!g.words?.length };
  g.audio.sourceAudio = false;
}

function buildShort(g, videos, images, opts) {
  const target = clamp(opts.targetLen || 30, 7, 90);
  g.outputs = opts.outputs?.length ? opts.outputs : ['9:16'];
  if (g.music) {
    // hook = strongest bar-aligned window (usually the first chorus/drop)
    const bars = g.music.downbeats.length ? g.music.downbeats : [0];
    const curve = g.music.energyCurve; let best = bars[0], bestE = -1;
    for (const b of bars) {
      if (b + target > g.music.duration) break;
      const seg = curve.slice(Math.floor(b * 4), Math.floor((b + target) * 4));
      const e = seg.reduce((x, y) => x + y, 0) / Math.max(1, seg.length) + 0.5 * (curve[Math.floor(b * 4) + 2] || 0);
      if (e > bestE) { bestE = e; best = b; }
    }
    g.music.offset = round(Math.max(0, best - 0.0));
    const end = Math.min(g.music.duration, best + target);
    const endBar = g.music.downbeats.find((d) => d >= end - 0.5 && d <= end + 2) || end;
    fillSlots(g, beatSlots(g, best, endBar), videos, images, opts);
    g.audio.sourceAudio = false;
    g.captions = { style: 'heavy', position: 'center', enabled: !!g.words?.length };
    return;
  }
  // talking / action footage: auto-clip the best window, drop dead air, punch-in every ~2.5 s
  const v = videos[0];
  if (!v) { images.forEach((im, i) => g.clips.push({ id: `c${i}`, source: im.id, in: 0, out: 3, start: i * 3, speed: 1, fx: { kenBurns: i % 2 ? 'in' : 'out' } })); return; }
  const win = v.duration > target + 5 ? findHook(v.energy || [], v.cuts || [], Math.round(target)) : 0;
  const end = Math.min(v.duration, win + target);
  const keep = speechSegments(v, win, end);
  let t = 0, n = 0;
  for (const [a, b] of keep) {
    for (let s = a; s < b - 0.3; s += 2.5) {
      const e = Math.min(b, s + 2.5);
      g.clips.push({ id: `c${n}`, source: v.id, in: round(s), out: round(e), start: round(t), speed: 1, fx: n % 2 ? { zoomPunch: 0.08 } : {} });
      t += e - s; n++;
    }
  }
  g.captions = { style: 'pop', position: 'center', enabled: !!g.words?.length };
  g.meta.hookWindow = [win, end];
}

function speechSegments(v, a, b, pad = 0.15) {
  const sil = (v.silences || []).filter((s) => s.end > a && s.start < b && s.end - s.start > 0.6);
  const out = []; let cur = a;
  for (const s of sil) { if (s.start + pad > cur + 0.3) out.push([round(cur), round(s.start + pad)]); cur = Math.max(cur, s.end - pad); }
  if (b - cur > 0.3) out.push([round(cur), round(b)]);
  return out;
}

function buildLong(g, videos, images, opts) {
  g.outputs = opts.outputs?.length ? opts.outputs : ['16:9'];
  let t = 0, n = 0; const chapters = [];
  for (const v of videos) {
    chapters.push({ start: round(t), title: v.name.replace(/\.[^.]+$/, '') });
    for (const [a, b] of speechSegments(v, 0, v.duration)) {
      const c = { id: `c${n++}`, source: v.id, in: a, out: b, start: round(t), speed: 1, fx: {} };
      if (b - a > 6) c.fx.pushIn = 0.05; // slow camera push-in keeps long takes alive
      g.clips.push(c); t += b - a;
      if (g.clips.length > 1 && a - (g.clips[g.clips.length - 2].out || 0) > 2.5 && t - chapters[chapters.length - 1].start > 120) chapters.push({ start: round(c.start), title: `Part ${chapters.length + 1}` });
    }
  }
  for (const im of images) { g.clips.push({ id: `c${n++}`, source: im.id, in: 0, out: 4, start: round(t), speed: 1, fx: { kenBurns: 'in' } }); t += 4; }
  g.meta.chapters = chapters;
  g.captions = { style: 'clean', position: 'bottom', enabled: !!g.words?.length };
  g.audio.sourceAudio = true;
  void opts;
}

/** Look Arc on the PC graph: one LUT per song section label, chosen by mood from the registry packs. */
export function lookArcPc(g, registry, { arc = 'signature', looksLog = false } = {}) {
  const A = ARCS[arc] || ARCS.signature; const luts = (registry?.luts || []).filter((l) => !l.builtin);
  const pool = (mood) => { const m = luts.filter((l) => moodOf(l) === mood && isLogLut(l) === looksLog); return m.length ? m : luts.filter((l) => moodOf(l) === mood && !isLogLut(l)); };
  const chosen = new Map(); const summary = [];
  g.clips.forEach((c, i) => {
    const label = c.section || 'verse'; const mood = A[label] || A.verse;
    if (!chosen.has(label)) { const p = pool(mood); const l = p.length ? p[(label.length * 7 + i) % p.length] : null; chosen.set(label, l); summary.push({ label, mood, lut: l ? `${l.pack} / ${l.name}` : 'main grade' }); }
    const l = chosen.get(label); if (l && !c.lut) { c.lut = l.id; c.lutAmt = 0.85; }
  });
  g.grade.arc = { name: A.name, sections: summary };
  return summary;
}

/** Sounds with jobs: risers into choruses/drops, an impact on them, reverses into other sections, whooshes between. */
export function layerSfx(g, registry) {
  const by = (c) => (registry?.sfx || []).filter((s) => s.category === c);
  const risers = by('riser').concat(by('reverse')), hits = by('hit').concat(by('bass-drop')), whooshes = by('whoosh'), revs = by('reverse').concat(by('riser'));
  const off = g.music?.offset || 0, dur = timelineDuration(g);
  let i = 0;
  if (g.music) {
    for (const s of g.music.sections) {
      const t = s.start - off; if (t < 1 || t > dur - 0.5) continue;
      const big = s.label === 'drop' || s.label === 'chorus' || s.label === 'solo';
      if (big && risers.length) g.sfx.push(placeSfx(risers[i % risers.length], t, 0.55));
      if (big && hits.length) g.sfx.push(placeSfx(hits[i % hits.length], t, 0.8));
      else if (!big && revs.length && i % 2) g.sfx.push(placeSfx(revs[i % revs.length], t, 0.45));
      else if (!big && whooshes.length) g.sfx.push(placeSfx(whooshes[i % whooshes.length], t, 0.45));
      i++;
    }
  } else if (whooshes.length && g.mode === 'short') {
    g.clips.filter((c) => c.fx.zoomPunch).slice(0, 8).forEach((c, k) => g.sfx.push(placeSfx(whooshes[k % whooshes.length], c.start, 0.3)));
  }
}
