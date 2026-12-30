// On-device Auto-Director: (template, media metas, optional song analysis) -> project timeline.
// Cuts land on beats (faster in choruses/drops), every clip uses its most interesting unused
// moment, effects hit kicks/snares, SFX sit on cuts and drops, text follows the template script.
import { uid, newProject, layout, clipDur, relockLip } from './timeline.js';
import { syncedIn } from './sync.js';
import { applyLookArc } from './lookarc.js';
import { placeSfxArc } from './sfxdirector.js';
import { PRO_TITLES, proTitleItem } from './protitles.js';
import { SFX_ROLES } from './sfxroles.js';
import { grammarScore, pacedBeats, scaleOf, grammarOf } from './grammar.js';
import { applyRetention } from './retention.js';
import { getBrand, brandText, logoSrc } from './brand.js';

const TR_MAP = {
  cut: null, zoom: 'CrossZoom', whip: 'WhipPan', glitch: 'GlitchDisplace', flash: 'FlashFade', dissolve: 'Fade',
  black: 'FadeColor', white: 'FadeColor', slide: 'Directional', spin: 'WhipSpin', blur: 'DefocusBlur', shake: 'CameraShake',
};
const TR_PARAMS = { black: { color: [0, 0, 0] }, white: { color: [1, 1, 1] } };

/** Singing share near song time t from a YAMNet map [{t, v}] (null when there is no map). */
const voiceAt = (voice, t) => { if (!voice?.length) return null; let b = voice[0]; for (const e of voice) if (Math.abs(e.t - t) < Math.abs(b.t - t)) b = e; return b.v; };

function interest(meta, t0, t1) {
  const s = (meta.samples || []).filter((x) => x.t >= t0 && x.t <= t1);
  if (!s.length) return 0.3;
  const sharpMax = Math.max(...(meta.samples || []).map((x) => x.sharp), 1e-6);
  return s.reduce((a, x) => a + x.motion * 6 + (x.sharp / sharpMax) * 0.8 + (x.bright > 0.12 && x.bright < 0.9 ? 0.3 : -0.4), 0) / s.length;
}

/** Choose the song window [start, end) for the template and target length. */
export function songWindow(an, tpl, targetLen) {
  if (!an) return { start: 0, end: targetLen || 20 };
  const dur = an.duration, len = Math.min(targetLen || tpl.maxLen || 30, dur);
  if (tpl.fullSong && !targetLen) return { start: 0, end: dur };
  if (len >= dur - 0.5) return { start: 0, end: dur };
  const bar = an.downbeats?.length > 1 ? an.downbeats[1] - an.downbeats[0] : 2;
  const want = tpl.pickSection || 'chorus';
  const sec = an.sections?.find((s) => s.label === want) || an.sections?.find((s) => s.label === 'drop' || s.label === 'chorus');
  let start = sec ? Math.max(0, sec.start - (len > 20 ? 2 * bar : 0)) : 0;
  const db = an.downbeats?.length ? an.downbeats : an.beats || [];
  if (db.length) start = db.reduce((b, x) => (Math.abs(x - start) < Math.abs(b - start) ? x : b), db[0]);
  if (start + len > dur) start = Math.max(0, dur - len);
  return { start, end: start + len };
}

/** Footage role: 'broll' (cutaways) or 'perf' (performance). Set by the user in the library, else
 *  guessed: names like "broll", "b-roll", "cutaway", "insert" and photos count as B-roll. */
export function roleOf(m) { return m.role || (/b[-_ ]?roll|cutaway|insert|scenery/i.test(m.name || '') || m.kind === 'image' ? 'broll' : 'perf'); }
const phaseOf = (tpl, an, t) => (tpl.phases ? tpl.phases[sectionAt(an, t).label] || tpl.phases.verse : null);
function sectionAt(an, t) { return an?.sections?.find((s) => t >= s.start && t < s.end) || { label: 'verse', energy: 0.5 }; }

/** Cut times (relative to window start) from the beat grid. */
export function cutGrid(an, win, tpl) {
  const lastChorus = [...(an?.sections || [])].reverse().find((x) => ['chorus', 'drop'].includes(x.label) && x.start < win.end);
  const len = win.end - win.start;
  let beats = an?.beats?.filter((b) => b >= win.start && b < win.end) || [];
  if (beats.length < 4) { const bpm = an?.bpm || 120, step = 60 / bpm; beats = []; for (let t = win.start; t < win.end; t += step) beats.push(t); }
  const cuts = [0]; let i = 0;
  while (i < beats.length) {
    const sec = sectionAt(an, beats[i]);
    let n = tpl.beats || 2;
    if (tpl.phases) n = (tpl.phases[sec.label] || tpl.phases.verse).beats || n;
    else if (tpl.energyCuts !== false) { if (['chorus', 'drop', 'solo'].includes(sec.label)) n = Math.max(1, Math.round(n / 2)); else if (['intro', 'break', 'outro'].includes(sec.label)) n = n * 2; }
    if (tpl.grammar) { const prevT = i ? beats[i - 1] : -1; n = pacedBeats(tpl.grammar, n, { label: sec.label, lastChorus: lastChorus && sec.start === lastChorus.start, sectionStart: sec.start !== undefined && prevT < sec.start + 0.01 && beats[i] - sec.start < 1.5 }); }
    if (cuts.length === 1 && tpl.firstBeats) n = Math.min(n, tpl.firstBeats);
    i += n; if (i < beats.length) { const t = beats[i] - win.start; if (t - cuts[cuts.length - 1] >= 0.28 && len - t >= 0.4) cuts.push(t); }
  }
  return { cuts, beats: beats.map((b) => b - win.start) };
}

/**
 * Build the project.
 * opts: { template, media:[meta], song: meta|null, targetLen, aspect, lyrics: [lines], hook, brandLogo:boolean }
 */
/** Format-aware template: vertical/square feeds decide in 1-2 s, so slow phases (intro, break,
 *  outro at 8 beats) are cut to 4 beats outside 16:9. Landscape keeps the cinematic pacing. */
export const logoSpot = (aspect, corner) => {
  const land = aspect === '16:9' || aspect === '21:9' || aspect === '4:3';
  const c = corner || (land ? 'br' : 'tr'); const xr = land ? 0.88 : 0.86, yb = land ? 0.9 : 0.86;
  return { x: c[1] === 'l' ? 1 - xr : xr, y: c[0] === 't' ? (land ? 0.1 : 0.1) : yb };
};
/** Chapter list for a YouTube description ("0:00 Intro"), from section changes >= 20 s apart. */
export function chapterList(an, win, len) {
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const names = { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', drop: 'Drop', solo: 'Solo', break: 'Break', outro: 'Outro', bridge: 'Bridge' };
  const out = [{ t: 0, title: names[(an?.sections || []).find((s) => s.start <= win.start + 0.5 && s.end > win.start)?.label] || 'Intro' }]; const n = {};
  for (const s of an?.sections || []) {
    const t = s.start - win.start; if (t <= 0.5 || t >= len - 5 || t - out.at(-1).t < 20) continue;
    n[s.label] = (n[s.label] || 0) + 1; const base = names[s.label] || 'Part';
    out.push({ t, title: n[s.label] > 1 || ['verse', 'chorus'].includes(s.label) ? `${base} ${n[s.label]}` : base });
  }
  return out.map((c) => ({ ...c, t: +c.t.toFixed(2), label: `${fmt(c.t)} ${c.title}` }));
}
/** A file name that is not a title ("song.m4a", "audio_0012.mp3", "VID_2026...") gives no title. */
export const songTitle = (name) => { const n = String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim(); return !n || /^(song|audio|track|music|untitled|new recording|recording|voice|vid|aud|img|ptt)?\s*[\d\s]*$/i.test(n) || /^(vid|aud|rec)\s?\d/i.test(n) ? '' : n; };
export function adaptTemplate(tpl, aspect) {
  if ((aspect || tpl.aspect) === '16:9') return tpl;
  if (!tpl.phases) return { ...tpl, firstBeats: Math.min(tpl.beats || 2, 4) };
  const phases = Object.fromEntries(Object.entries(tpl.phases).map(([k, ph]) => [k, { ...ph, beats: Math.min(ph.beats || 4, 4) }]));
  return { ...tpl, phases };
}
export function autoEdit(opts) {
  const tpl = adaptTemplate(opts.template, opts.aspect); const visuals = opts.media.filter((m) => m.kind === 'video' || m.kind === 'image');
  if (!visuals.length) throw new Error('Add at least one video or photo');
  const p = newProject({ aspect: opts.aspect || tpl.aspect || '9:16', template: tpl.id, name: opts.name || tpl.name });
  for (const m of opts.media) p.media[m.id] = m;
  const an = opts.song?.analysis || null;
  const total = visuals.reduce((a, m) => a + (m.kind === 'video' ? m.duration : 2.5), 0);
  const targetLen = opts.targetLen || tpl.maxLen || (an ? Math.min(an.duration, p.aspect === '16:9' ? 90 : 30) : Math.min(60, Math.max(8, total)));
  const win = songWindow(an, tpl, targetLen);
  const { cuts, beats } = cutGrid(an, win, tpl);
  const len = win.end - win.start; cuts.push(len);

  // ---- assign media to slots ----
  const used = new Map(); const order = [...visuals]; let prevId = null; let prevG = null; // the same file twice in a row = a jump cut
  if (tpl.beforeAfter) order.sort((a, b) => (a.added || 0) - (b.added || 0));
  let rr = 0;
  const roles = new Set(order.map(roleOf)); const useRoles = !!tpl.phases && roles.size > 1;
  const trPoolAll = tpl.tr || ['cut']; const zoomPool = Array.isArray(tpl.zoom) ? tpl.zoom : [tpl.zoom || 'none'];
  for (let s = 0; s < cuts.length - 1; s++) {
    const slot = cuts[s + 1] - cuts[s], tAbs = win.start + cuts[s], sec = sectionAt(an, tAbs), ph = phaseOf(tpl, an, tAbs);
    // ph.broll = share of B-roll slots in this phase (default: all or none, from ph.role)
    const share = ph ? ph.broll ?? (ph.role === 'broll' ? 1 : 0) : 0;
    const want = ph ? (((s * 0.618034) % 1) < share ? 'broll' : 'perf') : null;
    // YAMNet singing map: performance (lip-sync) where there is a voice, B-roll in the instrumental parts
    const vAt = voiceAt(opts.song?.voice, tAbs); const vWant = vAt === null ? null : vAt > 0.35 ? 'perf' : vAt < 0.12 ? 'broll' : null;
    const gctx = tpl.grammar ? { prev: prevG, sectionStart: !!(an?.sections?.length) && Math.abs(sec.start - tAbs) < 1.6, voice: vAt, pos: an ? tAbs / an.duration : s / cuts.length } : null;
    const gram = (m, a, b) => (gctx ? grammarScore(tpl.grammar, m, a, b, { ...gctx, role: roleOf(m) }) : 0);
    const roleBonus = (m) => (useRoles && want ? (roleOf(m) === want ? 0.9 : -0.9) : 0) + (vWant && roles.size > 1 ? (roleOf(m) === vWant ? 0.5 : -0.5) : 0);
    const synced = (m) => m.sync && opts.song && m.sync.song === opts.song.id && roleOf(m) !== 'broll';
    // pick the media with the best unused window, rotating so every file appears
    const minUses = (m) => Math.min(...order.filter((o) => roleOf(o) === roleOf(m)).map((o) => used.get(o.id)?.length || 0));
    // while any file (of any role) has not been used yet, repeating one costs more than the role preference
    const anyUnused = order.some((o) => (o.duration || o.kind === 'image') && !(used.get(o.id)?.length));
    const reuse = (m) => (anyUnused && used.get(m.id)?.length ? 2 : 0);
    // fair rotation (every file before any repeats); a progression grammar (wide -> close) may lean once all were used
    const fair = !anyUnused && tpl.grammar && grammarOf(tpl.grammar)?.progression ? 0.35 : 8;
    let best = null;
    for (let k = 0; k < order.length; k++) {
      const m = order[(rr + k) % order.length];
      const speed = typeof tpl.speed === 'number' ? tpl.speed : 1;
      if (m.kind === 'image') { const sc = 0.4 + gram(m, 0, slot) - (m.id === prevId ? 4 : 0) - ((used.get(m.id)?.length || 0) - minUses(m)) * fair - (used.get(m.id)?.length || 0) * 0.3 - k * 0.05 + roleBonus(m) - reuse(m); if (!best || sc > best.sc) best = { m, sc, in: 0, out: slot, speed: 1 }; continue; }
      const need = slot * speed; const ranges = used.get(m.id) || [];
      const dur = m.duration || 0; if (dur < 0.3) continue;
      // lip-synced take: only the in-point that matches the song is allowed, at normal speed
      if (synced(m)) {
        const a = syncedIn(m.sync, tAbs, slot, dur); const pen = (ranges.length - minUses(m)) * fair + (m.id === prevId ? 4 : 0) + k * 0.04;
        if (a === null) { const sc = -3 - pen + roleBonus(m); if (!best || sc > best.sc) best = { m, sc, in: 0, out: Math.min(slot, dur), speed: Math.max(0.5, Math.min(1, dur / slot)) }; continue; }
        const overlap = ranges.reduce((o, r) => o + Math.max(0, Math.min(a + slot, r[1]) - Math.max(a, r[0])), 0);
        const sc = interest(m, a, a + slot) + (tpl.lipsync ? 3 : 1.5) - overlap * 2 - pen + roleBonus(m) + gram(m, a, a + slot);
        if (!best || sc > best.sc) best = { m, sc, in: a, out: a + slot, speed: 1, lip: true };
        continue;
      }
      const span = Math.min(need, dur), sp = span < need ? Math.max(0.5, span / slot) : speed;
      let bestIn = 0, bestSc = -1e9;
      const steps = Math.max(1, Math.min(24, Math.floor((dur - span) / 0.5)));
      for (let j = 0; j <= steps; j++) {
        const a = ((dur - span) * j) / steps, b = a + span;
        const overlap = ranges.reduce((o, r) => o + Math.max(0, Math.min(b, r[1]) - Math.max(a, r[0])), 0);
        // within its role (performance / B-roll), a file used fewer times always wins: all the footage appears before any clip repeats
        const sc = interest(m, a, b) + gram(m, a, b) - overlap * 2 - (ranges.length - minUses(m)) * fair - (m.id === prevId ? 4 : 0) - k * 0.04 + roleBonus(m) - reuse(m);
        if (sc > bestSc) { bestSc = sc; bestIn = a; }
      }
      if (!best || bestSc > best.sc) best = { m, sc: bestSc, in: bestIn, out: bestIn + span, speed: sp };
    }
    if (!best) break;
    rr = (order.indexOf(best.m) + 1) % order.length; prevId = best.m.id; if (tpl.grammar) prevG = { m: best.m, scale: scaleOf(best.m, best.in, best.out) };
    used.set(best.m.id, [...(used.get(best.m.id) || []), [best.in, best.out]]);
    const trPool = ph?.tr || trPoolAll; const trKey = trPool[s % trPool.length];
    const hi = ['chorus', 'drop', 'solo'].includes(sec.label);
    const clip = {
      id: uid('c'), media: best.m.id, kind: best.m.kind, in: +best.in.toFixed(3), out: +(best.in + (best.m.kind === 'image' ? slot : slot * best.speed)).toFixed(3), speed: best.m.kind === 'image' ? 1 : +best.speed.toFixed(3),
      ramp: !best.lip && tpl.speed === 'ramp' && best.m.kind === 'video' && hi && s % 2 === 0 ? 'montage' : 'none', ...(best.lip ? { lip: true } : {}),
      vol: an ? (best.m.speech ? 1 : (tpl.keepAudio ?? 0)) : 1, fit: 'cover', scale: 1, x: 0, y: 0, rot: 0,
      zoom: best.m.kind === 'image' ? 'kenburns' : zoomPool[s % zoomPool.length], filter: { id: 'inherit', amt: 1 }, adj: {}, fx: {}, anim: { in: 'none', out: 'none' },
      transition: TR_MAP[trKey] ? { name: TR_MAP[trKey], dur: Math.min(0.45, slot * 0.4), params: TR_PARAMS[trKey] || {} } : { name: 'cut', dur: 0 },
    };
    // talking clips play at normal speed so the words stay natural; the song is ducked under them below
    if (an && best.m.speech && !best.lip && best.m.kind === 'video') { clip.speed = 1; clip.ramp = 'none'; clip.out = +Math.min(best.m.duration, clip.in + slot).toFixed(3); }
    if (clip.ramp !== 'none') clip.out = +(clip.in + slot * clip.speed).toFixed(3);
    if (best.m.kind === 'video' && clip.out > best.m.duration) { clip.out = best.m.duration; clip.speed = +((clip.out - clip.in) / slot).toFixed(3); }
    p.video.push(clip);
  }
  // transitions overlap clips: stretch each clip's end by its transition so the cut grid stays on the beat
  p.video.forEach((c, i) => { const nx = p.video[i + 1]; if (nx && c.transition.name !== 'cut') { c.transition.dur = +Math.min(c.transition.dur, 0.4 * clipDur(nx), 0.4 * clipDur(c)).toFixed(3); const extra = c.transition.dur * c.speed; const m = p.media[c.media]; if (c.kind === 'image' || c.out + extra <= (m.duration || 1e9)) c.out = +(c.out + extra).toFixed(3); else c.transition = { name: 'cut', dur: 0 }; } });
  p.video.at(-1).transition = { name: 'cut', dur: 0 };
  { const over = layout(p).duration - len; const last = p.video.at(-1); if (over > 0.02 && clipDur(last) > over + 0.2) last.out = +(last.out - over * (last.speed || 1)).toFixed(3); }

  // ---- look ----
  p.filter = { id: tpl.filter || 'none', amt: tpl.filterAmt ?? 1 };
  const fxPool = tpl.phases ? [...new Set(Object.values(tpl.phases).flatMap((x) => x.fx || []))] : tpl.fx || [];
  if (fxPool.includes('vignette')) p.adj.vignette = 0.45;
  if (fxPool.includes('grain')) p.adj.grain = 0.35;
  if (fxPool.includes('vhs')) p.effects.push({ id: uid('e'), type: 'vhs', start: 0, end: len, amount: 0.6 });
  if (fxPool.includes('glow')) p.effects.push({ id: uid('e'), type: 'glow', start: 0, end: len, amount: 0.5 });

  // ---- beat effects (kicks/snares inside the window) ----
  const rel = (arr) => (arr || []).filter((t) => t >= win.start && t < win.end).map((t) => t - win.start);
  const kicks = rel(an?.kicks), snares = rel(an?.snares), downs = rel(an?.downbeats);
  const hiAt = (t) => ['chorus', 'drop', 'solo'].includes(sectionAt(an, t + win.start).label);
  // with phases an effect only fires inside the sections whose phase lists it
  const on = (type) => (t) => (tpl.phases ? (phaseOf(tpl, an, t + win.start)?.fx || []).includes(type) : hiAt(t));
  let i0 = 0;
  const fx = (type, t, d, amount = 1) => p.effects.push({ id: uid('e'), type, start: +t.toFixed(3), end: +(t + d).toFixed(3), amount });
  if (fxPool.includes('punch')) for (const t of downs.filter(tpl.phases ? on('punch') : () => true)) fx('punch', t, 0.3, hiAt(t) ? 1 : 0.6);
  if (fxPool.includes('shake')) for (const t of kicks.filter(on('shake')).filter((_, i) => i % 2 === 0)) fx('shake', t, 0.22, 0.8);
  if (fxPool.includes('rgb')) for (const t of snares.filter(on('rgb')).filter((_, i) => i % 2 === 0)) fx('rgb', t, 0.18, 0.9);
  if (fxPool.includes('glitch')) for (const c of cuts.slice(1, -1).filter((_, i) => i % 3 === 0)) fx('glitch', Math.max(0, c - 0.08), 0.22, 0.8);
  if (fxPool.includes('poster')) for (const t of snares.filter(on('poster')).filter((_, i) => i % 3 === 0)) fx('poster', t, 0.12 + (i0 = (i0 + 1) % 3) * 0.06, 1);
  if (fxPool.includes('flash-red')) for (const t of snares.filter(hiAt).filter((_, i) => i % 4 === 0)) fx('flash-red', t, 0.2);
  const drops = (an?.sections || []).filter((s) => ['drop', 'chorus'].includes(s.label) && s.start > win.start + 0.5 && s.start < win.end - 1).map((s) => s.start - win.start);
  if (fxPool.includes('flash')) for (const t of drops) fx('flash', t, 0.35);
  if (fxPool.includes('strobe')) for (const t of drops) fx('strobe', t, Math.min(1.2, 60 / (an?.bpm || 120) * 2), 0.8);
  if (!drops.length && fxPool.includes('flash') && cuts.length > 3) fx('flash', cuts[Math.floor(cuts.length / 2)], 0.3);

  // ---- director signature: each style has its own effect vocabulary from the 64-effect bank ----
  // tpl.sig = [{ type, at: 'sections'|'drops'|'chorus'|'downbeats'|'start'|'end'|'all', every, dur, amount }]
  for (const g of tpl.sig || []) {
    const secs = (an?.sections || []).filter((x) => x.start > win.start + 0.5 && x.start < win.end - 1);
    const pts = g.at === 'sections' ? secs.map((x) => x.start - win.start) : g.at === 'drops' ? drops
      : g.at === 'chorus' ? secs.filter((x) => ['chorus', 'drop'].includes(x.label)).map((x) => x.start - win.start)
      : g.at === 'downbeats' ? downs.filter(hiAt) : g.at === 'start' ? [0] : g.at === 'end' ? [Math.max(0, len - (g.dur || 2))] : g.at === 'all' ? [0] : [];
    pts.filter((_, i) => i % (g.every || 1) === 0).forEach((t) => fx(g.type, t, g.at === 'all' ? len : g.dur || 1, g.amount ?? 1));
  }
  if (tpl.fxDensity && tpl.fxDensity < 1) { const keep = Math.max(1, Math.round(1 / tpl.fxDensity)); let k = 0; p.effects = p.effects.filter((e) => e.end - e.start > 2 || (k++ % keep) === 0); }

  // ---- grade: Look Arc (a LUT mood per song section, from your packs or the built-ins) ----
  const arc = opts.lookArc ?? tpl.lookArc;
  if (arc) p.lookArcSummary = applyLookArc(p, { an, win, luts: opts.luts || [], arc, amt: opts.lutAmt ?? 0.85, seed: opts.seed || 1 });

  // ---- audio ----
  if (opts.song) p.audio.push({ id: uid('a'), kind: 'music', media: opts.song.id, start: 0, in: +win.start.toFixed(3), out: +win.end.toFixed(3), vol: 1, fadeIn: win.start > 0 ? 0.3 : 0, fadeOut: 1.2 });
  const sfxArc = opts.sfxArc ?? tpl.sfxArc;
  const sfx = sfxArc ? {} : tpl.sfx || {}; const sfxAt = (id, t, vol = 0.7) => id && t >= 0 && t < len && p.audio.push({ id: uid('a'), kind: 'sfx', sfx: id, start: +Math.max(0, t).toFixed(3), vol });
  if (sfx.start) sfxAt(sfx.start, Math.max(0, (drops[0] ?? Math.min(len, 3)) - 3), 0.5);
  if (sfx.drop) for (const t of drops.slice(0, 3)) sfxAt(sfx.drop, t, 0.8);
  if (sfx.cut) cuts.slice(1, -1).forEach((t, i) => { if (i % 4 === 1) sfxAt(sfx.cut, Math.max(0, t - 0.15), 0.45); });
  if (sfx.section) for (const s of (an?.sections || []).slice(1)) if (s.start > win.start && s.start < win.end) sfxAt(sfx.section, s.start - win.start, 0.6);
  if (sfx.end) sfxAt(sfx.end, Math.max(0, len - 1.2), 0.6);

  // ---- text ----
  const BR = getBrand();
  const T = (o) => { const text = brandText(o.text, BR); if (!String(text || '').trim()) return; p.text.push({ id: uid('t'), x: 0.5, y: 0.42, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' }, ...o, text }); };
  const firstDrop = drops[0] ?? len * 0.4;
  if (!tpl.hooks && (opts.hook || tpl.text)) { const tx = tpl.text || { style: 'hook', at: 0, dur: 2.5 }; const htxt = opts.hook || tx.text; const need = (String(htxt).match(/\S+/g) || []).length / 3.2 + 0.4;
    T({ text: htxt, style: tx.style, start: tx.at || 0, end: Math.min(len, (tx.at || 0) + (tx.dur > 50 ? len : Math.max(tx.dur || 2.5, need))), y: tx.style === 'lower' ? 0.8 : tx.style === 'stamp' ? 0.08 : 0.38 }); }
  if (tpl.script?.length) {
    const seq = tpl.script.filter((s) => !s.at && !s.hold); let tcur = 0;
    for (const s of tpl.script) {
      if (s.hold === 'untilDrop') T({ text: s.t, style: s.style || 'hook', start: 0, end: Math.max(1.5, firstDrop), y: 0.3 });
      else if (s.hold === 'all') T({ text: s.t, style: s.style || 'bubble', start: 0, end: len, y: 0.2 });
      else if (s.at === 'drop') T({ text: s.t, style: s.style || 'hook', start: firstDrop, end: Math.min(len, firstDrop + 3), y: 0.6 });
      else if (s.at === 'half') T({ text: s.t, style: s.style || 'title', start: len / 2, end: Math.min(len, len / 2 + 2.5), y: 0.2 });
      else if (s.at === 0) T({ text: s.t, style: s.style || 'title', start: 0, end: Math.min(len / 2, 2.5), y: 0.2 });
      else { const d = len / Math.max(1, seq.length); T({ text: s.t, style: s.style || 'caption', start: +tcur.toFixed(2), end: +Math.min(len, tcur + d).toFixed(2), y: 0.5, anim: { in: 'type', out: 'fade', loop: 'none' } }); tcur += d; }
    }
  }
  if (tpl.titleCard) {
    T({ text: `${BR.mode === 'bd316' ? 'bleeding debts316' : (BR.name || '').toLowerCase()}\n${(opts.title || songTitle(opts.song?.name)).toLowerCase()}`.trim(), style: 'bd-title', start: 0, end: Math.min(len, 4), x: 0.32, y: 0.32, anim: { in: 'fade', out: 'fade', loop: 'none' } });
  }
  if (tpl.hooks?.length) {
    const hooks = opts.hook ? [opts.hook, ...tpl.hooks.slice(1)] : tpl.hooks; const each = Math.min(3.2, len / (hooks.length + 1.5));
    hooks.forEach((h, i) => T({ text: h, style: tpl.hookStyle || 'hook', start: +(i * each).toFixed(2), end: +((i + 1) * each).toFixed(2), y: 0.33, anim: { in: 'fade', out: 'none', loop: 'none' } }));
    if (tpl.songTitle) T({ keepCase: true, text: opts.title || songTitle(opts.song?.name) || 'NEW SINGLE', style: tpl.hookStyle || 'hook', start: +(hooks.length * each).toFixed(2), end: len, y: 0.66, anim: { in: 'pop', out: 'none', loop: 'none' } });
  }
  const site = BR.mode === 'bd316' ? tpl.siteLine : BR.site;
  if (tpl.siteLine && site) T({ text: `${site}  ·  ${site}`, style: 'marquee', start: Math.max(0, len - 4), end: len, y: p.aspect === '16:9' ? 0.8 : 0.9, anim: { in: 'none', out: 'none', loop: 'marquee' } });
  if (opts.lyrics?.length) placeLyrics(p, opts.lyrics, downs.length ? downs : cuts, len, tpl.lyricStyle);
  // Pro title (motion from the DaVinci pack): opening card with the song title
  const proIdx = opts.proTitle ?? tpl.proTitle;
  if (proIdx !== undefined && proIdx !== null && proIdx !== false) {
    const pre = PRO_TITLES[Math.abs(+proIdx || 0) % PRO_TITLES.length]; const title = opts.title || songTitle(opts.song?.name) || 'NEW SINGLE';
    p.text.push(proTitleItem(pre, { start: 0.3, end: Math.min(len, p.aspect === '16:9' ? 5 : 3.2), y: p.aspect === '16:9' ? 0.5 : 0.42, text: title, sub: BR.mode === 'bd316' ? 'BLEEDING DEBTS 316' : (BR.name || 'NEW SINGLE').toUpperCase(), uid }));
  }
  // long format: chapter cards on section changes (lower left, side bar) + list for the description
  if ((opts.chapters ?? tpl.chapters) && len >= 90) {
    p.chapters = chapterList(an, win, len);
    const pre = PRO_TITLES.find((x) => x.name === 'Type + side bar') || PRO_TITLES[0];
    for (const c of p.chapters.slice(1)) p.text.push({ ...proTitleItem(pre, { start: c.t + 0.4, end: Math.min(len, c.t + 3.4), x: 0.24, y: 0.82, text: c.title, sub: '', uid }), chapter: true, size: 0.6 });
  }
  // logo: bottom-right on landscape (BD316 video look); top-right on vertical/square, clear of the
  // TikTok/Reels buttons and the lyric line
  const LS = logoSpot(p.aspect, opts.logoCorner);
  if (opts.brandLogo !== false) p.stickers.push({ id: uid('s'), kind: 'logo', ...logoSrc(), start: 0, end: len, x: LS.x, y: LS.y, scale: opts.logoScale || 0.22, rot: 0, opacity: 0.85, anim: { in: 'fade', out: 'none' } });
  else p.noLogo = true;
  // SFX Director (after text/logo so it sees the final cut): every sound has a job
  if (sfxArc) p.sfxSummary = placeSfxArc(p, { an, win, bank: opts.sfxBank || defaultBank(), level: typeof sfxArc === 'string' ? sfxArc : 'normal' });
  // Retention engine on shorts: hook by 1 s, a change every ~3 s, open loop -> payoff on the drop, loop seam
  const ret = opts.retention ?? tpl.retention ?? (p.aspect !== '16:9' && len <= 90);
  if (ret) applyRetention(p, { hooks: opts.hook ? [opts.hook] : tpl.hooks, drop: drops[0], beats, openLoop: tpl.openLoop ?? (tpl.format || tpl.script ? false : undefined), loop: tpl.loop });
  p.caption = tpl.caption || ''; p.music = tpl.music || '';
  p.beats = { bpm: an?.bpm || 0, beats, downbeats: downs, cuts: cuts.slice(0, -1), window: win };
  relockLip(p);
  // talking clips keep their voice: the song is lowered under them (auto-ducking), like CapCut
  if (an && p.video.some((c) => c.vol > 0 && p.media[c.media]?.speech)) { p.duck = { on: true, level: 0.3 }; p.speechKept = true; }
  return p;
}

const defaultBank = () => Object.fromEntries(Object.entries(SFX_ROLES).map(([k, r]) => [k, { id: r.builtin, builtin: true }]));

/** Spread lyric lines over bars (one line per bar, two bars for long lines). */
/** A lyric line on screen (any style): flagged when placed, or one of the lyric styles. */
export const isLyric = (t) => !!t.lyric || t.style === 'lyric' || t.style === 'bd-lyric';
export function placeLyrics(p, lines, grid, len, style = 'lyric') {
  p.text = p.text.filter((t) => !isLyric(t));
  const g = [...grid].filter((t) => t < len); if (!g.length) g.push(0);
  let gi = 0;
  for (const line of lines.map((l) => l.trim()).filter(Boolean)) {
    if (gi >= g.length) break;
    const span = line.length > 32 ? 2 : 1, start = g[gi], end = g[gi + span] ?? Math.min(len, start + 3);
    p.text.push({ id: uid('t'), text: line, style, lyric: true, start: +start.toFixed(3), end: +end.toFixed(3), x: 0.5, y: style === 'bd-lyric' ? 0.93 : 0.72, scale: 1, rot: 0, anim: style === 'bd-lyric' ? { in: 'fade', out: 'fade', loop: 'none' } : { in: 'words', out: 'fade', loop: 'none' } });
    gi += span;
  }
}

/** Lyric lines at times the user tapped (Lyric Studio): marks[i] = [start, end] in project seconds. */
export function placeLyricsTimed(p, lines, marks, style = 'lyric') {
  p.text = p.text.filter((t) => !isLyric(t));
  lines.map((l) => l.trim()).filter(Boolean).forEach((line, i) => {
    const m = marks[i]; if (!m || !(m[1] > m[0])) return;
    p.text.push({ id: uid('t'), text: line, style, lyric: true, start: +m[0].toFixed(3), end: +m[1].toFixed(3), x: 0.5, y: style === 'bd-lyric' ? 0.93 : 0.72, scale: 1, rot: 0, anim: style === 'bd-lyric' ? { in: 'fade', out: 'fade', loop: 'none' } : { in: 'words', out: 'fade', loop: 'none' } });
  });
}
