// Edit Graph: the non-destructive JSON edit decision list every module reads and writes.
// Timeline maths: a clip occupies [start, start + (out-in)/speed) on the timeline.
import { isOutput, clamp, round } from './util.mjs';

export const MODES = ['short', 'long', 'mv'];
export const CAPTION_STYLES = ['pop', 'karaoke', 'heavy', 'clean'];
export const TITLE_PRESETS = ['lower-third', 'imdb-credit', 'movie-title', 'kinetic-pop', 'glitch', 'pro'];
export const TEXT_KINDS = ['hook', 'caption', 'text', 'description', 'cta', 'title'];
export const FONTS = ['heavy', 'bold', 'body'];
export const ANIMS = ['auto', 'pop', 'fade', 'slide', 'zoom', 'none'];
export const BRAND_COLORS = ['red', 'gold', 'white', 'black'];
const isColor = (c) => typeof c === 'string' && (BRAND_COLORS.includes(c) || /^#[0-9a-f]{6}$/i.test(c));
const optNum = (v, lo, hi) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? undefined : clamp(+v, lo, hi));
const cleanPos = (p) => (p && Number.isFinite(+p.x) && Number.isFinite(+p.y) ? { x: clamp(+p.x, 0, 1), y: clamp(+p.y, 0, 1) } : undefined);
/** Style fields any text layer may carry (all optional; the brand kit fills the rest). */
function cleanStyle(o) {
  for (const k of ['color', 'outline']) if (o[k] !== undefined && !isColor(o[k])) delete o[k];
  if (o.box !== undefined && o.box !== 'none' && !isColor(o.box)) delete o.box;
  if (o.font !== undefined && !FONTS.includes(o.font)) delete o.font;
  if (o.anim !== undefined && !ANIMS.includes(o.anim)) delete o.anim;
  o.opacity = optNum(o.opacity, 0, 1); o.rotate = optNum(o.rotate, -180, 180);
  for (const k of ['opacity', 'rotate']) if (o[k] === undefined) delete o[k];
  return o;
}
export const ANCHORS = ['top', 'center', 'middle', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'left', 'right', 'upper-third', 'lower-third'];

export function emptyGraph(mode = 'short') {
  return {
    version: 1, mode, fps: 30,
    outputs: [mode === 'long' ? '16:9' : '9:16'],
    sources: {},
    music: null,
    clips: [], overlays: [], sfx: [],
    grade: { lut: null, intensity: 1, exposure: 0, temperature: 0, saturation: 1, contrast: 1, grain: 0, glow: 0, vignette: 0 },
    audio: { loudness: -14, duck: true, sourceAudio: mode !== 'mv', musicGain: 1 },
    captions: { style: 'pop', position: 'center' },
    meta: {},
  };
}

export const clipDur = (c) => (c.out - c.in) / (c.speed || 1);
export const timelineDuration = (g) => g.clips.reduce((m, c) => Math.max(m, c.start + clipDur(c)), 0);

/** Validate + normalise. Throws on structural errors; clamps numbers into safe ranges. */
export function validate(g) {
  const err = (m) => { throw new Error(`edit graph: ${m}`); };
  if (!g || g.version !== 1) err('version must be 1');
  if (!MODES.includes(g.mode)) err(`mode ${g.mode}`);
  if (!Array.isArray(g.outputs) || !g.outputs.length) err('outputs required');
  for (const a of g.outputs) if (!isOutput(a)) err(`output ${a} (use 9:16, 16:9, 1:1, 4:5 or WxH)`);
  if (!Array.isArray(g.clips)) err('clips array');
  g.clips.sort((a, b) => a.start - b.start);
  let t = 0;
  for (const c of g.clips) {
    if (!g.sources[c.source]) err(`clip ${c.id} unknown source ${c.source}`);
    const src = g.sources[c.source];
    c.speed = clamp(+c.speed || 1, 0.1, 8);
    c.in = Math.max(0, +c.in || 0);
    if (src.kind === 'video' && src.duration) c.out = Math.min(+c.out, src.duration);
    if (!(c.out > c.in)) err(`clip ${c.id} out must be > in`);
    if (c.start < t - 0.05) c.start = round(t); // no overlaps on the main track
    t = c.start + clipDur(c);
    c.fx ||= {};
    if (c.ramp) { c.ramp.from = clamp(+c.ramp.from || 1, 0.1, 8); c.ramp.to = clamp(+c.ramp.to || 1, 0.1, 8); }
  }
  // every on-video layer has a stable id so the phone can drag / restyle it at any time
  let nid = 1; const ids = new Set();
  g.overlays = (g.overlays || []).filter((o) => o && (o.type !== 'image' || g.sources[o.source]?.kind === 'image'));
  for (const o of g.overlays) {
    if (!o.id || ids.has(o.id)) { while (ids.has(`L${nid}`) || g.overlays.some((x) => x.id === `L${nid}`)) nid++; o.id = `L${nid++}`; }
    ids.add(o.id);
    o.start = Math.max(0, +o.start || 0); o.end = +o.end;
    if (!(o.end > o.start)) err(`overlay "${o.text ?? o.id}" end must be > start`);
    if (o.type === 'image') { o.width = clamp(+o.width || 0.3, 0.02, 1); o.pos = cleanPos(o.pos) || { x: 0.5, y: 0.5 }; cleanStyle(o); delete o.text; continue; }
    cleanStyle(o);
    if (o.type === 'title' && o.preset && !TITLE_PRESETS.includes(o.preset)) o.preset = 'movie-title';
    if (o.pos) o.pos = { x: clamp(+o.pos.x, 0, 1), y: clamp(+o.pos.y, 0, 1) };
    if (o.anchor && !ANCHORS.includes(o.anchor)) delete o.anchor;
    if (o.size) o.size = clamp(+o.size, 0.01, 0.3);
    o.text = String(o.text ?? '').slice(0, 300);
  }
  g.grade.intensity = clamp(+g.grade.intensity ?? 1, 0, 1);
  g.grade.grain = clamp(+g.grade.grain || 0, 0, 1);
  g.grade.glow = clamp(+g.grade.glow || 0, 0, 1);
  g.grade.vignette = clamp(+g.grade.vignette || 0, 0, 1);
  g.audio.loudness = clamp(+g.audio.loudness || -14, -30, -6);
  if (!CAPTION_STYLES.includes(g.captions?.style)) g.captions = { ...(g.captions || {}), style: 'pop', position: g.captions?.position || 'center' };
  if (g.captions.pos) g.captions.pos = cleanPos(g.captions.pos); if (!g.captions.pos) delete g.captions.pos;
  if (g.captions.size !== undefined) g.captions.size = clamp(+g.captions.size || 0.06, 0.01, 0.3);
  for (const k of ['fill', 'active']) if (g.captions[k] !== undefined && !isColor(g.captions[k])) delete g.captions[k];
  cleanStyle(g.captions);
  // brand logo layer: free position (centre, fractions), size, opacity, rotation, time window
  if (g.brand?.logo) {
    const L = g.brand.logo;
    if (L.pos) L.pos = cleanPos(L.pos); if (!L.pos) delete L.pos;
    if (L.position && !ANCHORS.includes(L.position)) delete L.position;
    if (L.width !== undefined) L.width = clamp(+L.width || 0.16, 0.03, 0.8);
    L.opacity = optNum(L.opacity, 0, 1); L.rotate = optNum(L.rotate, -180, 180); L.start = optNum(L.start, 0, 1e5); L.end = optNum(L.end, 0, 1e5);
    for (const k of ['opacity', 'rotate', 'start', 'end']) if (L[k] === undefined) delete L[k];
  }
  return g;
}

/** Resolve a natural target ({section:'chorus'} | {range:[a,b]} | 'all') to time ranges. */
export function targetRanges(g, target) {
  const dur = timelineDuration(g);
  if (!target || target === 'all' || target.all) return [[0, dur]];
  if (target.range) return [[+target.range[0], +target.range[1]]];
  if (target.section) {
    const want = String(target.section).toLowerCase();
    const alias = { hook: ['chorus', 'drop'], chorus: ['chorus', 'drop'], drop: ['drop', 'chorus'], solo: ['solo'], 'guitar solo': ['solo'], instrumental: ['solo', 'break', 'intro'], verse: ['verse'], intro: ['intro'], outro: ['outro'], bridge: ['break'], break: ['break'] };
    const labels = alias[want] || [want];
    const secs = (g.music?.sections || []).filter((s) => labels.includes(s.label)).map((s) => [s.start - (g.music.offset || 0), s.end - (g.music.offset || 0)]);
    if (!secs.length && (want === 'solo' || want === 'guitar solo')) {
      // no detected instrumental peak: fall back to the highest-energy section without vocals, else the top one
      const top = [...(g.music?.sections || [])].sort((a, b) => b.energy - a.energy)[0];
      return top ? [[top.start - (g.music.offset || 0), top.end - (g.music.offset || 0)]] : [];
    }
    return secs;
  }
  return [];
}

const overlaps = (c, [a, b]) => c.start < b && c.start + clipDur(c) > a;
export const clipsIn = (g, target) => { const rs = targetRanges(g, target); return g.clips.filter((c) => rs.some((r) => overlaps(c, r))); };

/** Beats (timeline time) inside the target. */
export function beatsIn(g, target, which = 'beats') {
  const off = g.music?.offset || 0;
  const list = (g.music?.[which] || []).map((t) => round(t - off)).filter((t) => t >= 0);
  const rs = targetRanges(g, target);
  return list.filter((t) => rs.some(([a, b]) => t >= a && t < b));
}

/**
 * Apply deterministic operations (from the AI prompt bar or the UI). Every op is pure data, so the
 * same op list always gives the same result; unknown ops are rejected, never guessed.
 */
export function applyOps(g, ops, registry) {
  const log = [];
  for (const op of ops) {
    switch (op.op) {
      case 'setLut': {
        const lut = findLut(registry, op.lut);
        if (!lut) { log.push(`no LUT matches "${op.lut}"`); break; }
        if (!op.target || op.target === 'all') { g.grade.lut = lut.id; if (op.intensity != null) g.grade.intensity = clamp(+op.intensity, 0, 1); }
        else for (const c of clipsIn(g, op.target)) c.lut = lut.id;
        log.push(`LUT ${lut.pack}/${lut.name} on ${describe(op.target)}`); break;
      }
      case 'flash': {
        const cs = clipsIn(g, op.target); cs.forEach((c) => (c.fx.flash = true));
        if (op.every === 'beat' || op.every === 'downbeat') {
          // cut every clip in the target on the beat grid so each hit gets its own flash
          splitOnBeats(g, op.target, op.every === 'downbeat' ? 'downbeats' : 'beats', (c) => (c.fx.flash = true));
        }
        log.push(`flash on ${describe(op.target)}`); break;
      }
      case 'zoomPunch': clipsIn(g, op.target).forEach((c) => (c.fx.zoomPunch = clamp(+op.amount || 0.12, 0.02, 0.4))); log.push(`zoom punch on ${describe(op.target)}`); break;
      case 'shake': clipsIn(g, op.target).forEach((c) => (c.fx.shake = clamp(+op.amount || 0.5, 0, 1))); log.push(`shake on ${describe(op.target)}`); break;
      case 'speedRamp': {
        let cs = clipsIn(g, op.target).filter((c) => g.sources[c.source].kind === 'video');
        // beat-cut sections: ramp the shot that opens each bar (a ramp on every 2-beat shot reads as stutter)
        if (cs.length > 4 && g.music?.downbeats?.length) { const off = g.music.offset || 0; const bars = cs.filter((c) => g.music.downbeats.some((d) => Math.abs(d - off - c.start) < 0.06)); if (bars.length) cs = bars.filter((_, i) => i % 2 === 0); }
        cs.forEach((c) => (c.ramp = { from: clamp(+op.from || 1, 0.1, 8), to: clamp(+op.to || 0.5, 0.1, 8), curve: op.curve || 'ease' }));
        log.push(`speed ramp ${op.from ?? 1}x→${op.to ?? 0.5}x on ${cs.length} clips`); break;
      }
      case 'captions': g.captions = { style: CAPTION_STYLES.includes(op.style) ? op.style : 'heavy', position: op.position || 'center', enabled: op.enabled !== false }; log.push(`captions ${g.captions.style} ${g.captions.position}`); break;
      case 'setOutputs': g.outputs = [...new Set((op.aspects || []).filter(isOutput))]; if (!g.outputs.length) g.outputs = ['9:16']; log.push(`outputs ${g.outputs.join(' + ')}`); break;
      case 'grade': for (const k of ['exposure', 'temperature', 'saturation', 'contrast', 'grain', 'glow', 'vignette', 'intensity']) if (op[k] != null) g.grade[k] = +op[k]; log.push('grade updated'); break;
      case 'addSfx': {
        const pool = (registry?.sfx || []).filter((s) => s.category === (op.category || 'whoosh'));
        if (!pool.length) { log.push(`no SFX in category ${op.category}`); break; }
        const times = op.at === 'sections' ? (g.music?.sections || []).map((s) => s.start - (g.music.offset || 0)).filter((t) => t > 0.5) : g.clips.slice(1).map((c) => c.start);
        times.forEach((t, i) => g.sfx.push(placeSfx(pool[i % pool.length], t, op.gain)));
        log.push(`${times.length} ${op.category} SFX`); break;
      }
      case 'title': g.overlays.push({ type: 'title', text: String(op.text || '').slice(0, 120), start: +op.start || 0, end: (+op.start || 0) + (+op.duration || 3), preset: TITLE_PRESETS.includes(op.preset) ? op.preset : 'movie-title' }); log.push(`title "${op.text}"`); break;
      case 'trim': { const a = +op.start || 0, b = +op.end || timelineDuration(g); g.clips = g.clips.filter((c) => c.start < b && c.start + clipDur(c) > a); log.push(`trim ${a}-${b}s`); break; }
      case 'text': {
        // any text, anywhere, any time: hooks, captions, descriptions, CTAs, titles
        const dur = timelineDuration(g);
        const kind = TEXT_KINDS.includes(op.kind) ? op.kind : 'text';
        let start = op.start != null ? +op.start : 0;
        if (op.at === 'end') start = Math.max(0, dur - (+op.duration || 3));
        else if (op.at && op.at !== 'start') { const rs = targetRanges(g, { section: op.at }); if (rs[0]) start = Math.max(0, rs[0][0]); }
        const len = +op.duration || (kind === 'hook' ? 2.8 : kind === 'description' ? 5 : 3);
        const o = { type: kind === 'title' ? 'title' : kind, text: String(op.text || '').slice(0, 300), start: round(start), end: round(Math.min(dur || start + len, start + len)), preset: kind === 'title' ? (TITLE_PRESETS.includes(op.preset) ? op.preset : 'movie-title') : undefined };
        if (op.pos) o.pos = op.pos; else if (op.anchor) o.anchor = op.anchor;
        if (op.size) o.size = +op.size;
        for (const k of ['color', 'box', 'outline', 'font', 'opacity', 'rotate', 'anim']) if (op[k] !== undefined) o[k] = op[k];
        if (!o.text) { log.push('text op without text skipped'); break; }
        // one hook / CTA at a time: a new one replaces any of the same kind that overlaps it
        if (kind === 'hook' || kind === 'cta') g.overlays = g.overlays.filter((x) => !(x.type === kind && x.start < o.end && x.end > o.start));
        g.overlays.push(o); log.push(`${kind} "${o.text.slice(0, 40)}" at ${op.pos ? `${Math.round(op.pos.x * 100)}%,${Math.round(op.pos.y * 100)}%` : op.anchor || 'default spot'} ${o.start}-${o.end}s`); break;
      }
      case 'moveText': {
        const hits = (g.overlays || []).filter((o) => !op.match || o.text.toLowerCase().includes(String(op.match).toLowerCase()) || o.type === op.match);
        for (const o of hits) { if (op.pos) { o.pos = op.pos; delete o.anchor; } else if (op.anchor) { o.anchor = op.anchor; delete o.pos; } if (op.size) o.size = +op.size; }
        if (op.match === 'captions' || op.match === 'lyrics') { if (op.pos) g.captions.pos = op.pos; if (op.anchor) g.captions.position = op.anchor; }
        log.push(`moved ${hits.length} text item(s)`); break;
      }
      case 'style': case 'layer': {
        // restyle / move any layer by id or text match: {id|match, text?, pos?, anchor?, size?, color?, box?, outline?, font?, opacity?, rotate?, anim?, start?, end?, width?}
        const hits = (g.overlays || []).filter((o) => (op.id ? o.id === op.id : !op.match || (o.text || '').toLowerCase().includes(String(op.match).toLowerCase()) || o.type === op.match));
        const patch = {}; for (const k of ['text', 'size', 'color', 'box', 'outline', 'font', 'opacity', 'rotate', 'anim', 'start', 'end', 'width', 'type']) if (op[k] !== undefined) patch[k] = op[k];
        if (patch.type && !(TEXT_KINDS.includes(patch.type) || TITLE_PRESETS.includes(patch.type))) delete patch.type;
        if (patch.type === 'title' || TITLE_PRESETS.includes(patch.type)) { patch.preset = TITLE_PRESETS.includes(patch.type) ? patch.type : 'movie-title'; patch.type = 'title'; }
        for (const o of hits) {
          if (o.type === 'image') { delete patch.type; delete patch.text; }
          Object.assign(o, patch);
          if (op.pos) { o.pos = op.pos; delete o.anchor; } else if (op.anchor) { o.anchor = op.anchor; delete o.pos; }
          if (op.grow) { const k = clamp(+op.grow, 0.2, 5); if (o.type === 'image') o.width = (o.width || 0.3) * k; else o.size = (o.size || 0.06) * k; }
        }
        if (['captions', 'lyrics'].includes(op.match) || op.id === 'lyrics') {
          const c = g.captions; for (const k of ['size', 'font', 'opacity', 'rotate']) if (op[k] !== undefined) c[k] = op[k];
          if (op.color) c.fill = op.color; if (op.active) c.active = op.active; if (op.grow) c.size = (c.size || 0.06) * clamp(+op.grow, 0.2, 5);
          if (op.pos) { c.pos = op.pos; } else if (op.anchor) { c.position = op.anchor; delete c.pos; }
          if (op.enabled !== undefined) c.enabled = !!op.enabled;
        }
        log.push(`restyled ${hits.length} layer(s)`); break;
      }
      case 'image': {
        if (!g.sources[op.source] || g.sources[op.source].kind !== 'image') { log.push('image layer needs an uploaded picture'); break; }
        const dur = timelineDuration(g), start = Math.max(0, +op.start || 0), len = +op.duration || Math.max(1, dur - start);
        g.overlays.push({ type: 'image', source: op.source, start: round(start), end: round(Math.min(dur || start + len, start + len)), pos: op.pos || { x: 0.5, y: 0.5 }, width: +op.width || 0.3, ...(op.opacity != null ? { opacity: +op.opacity } : {}), ...(op.rotate != null ? { rotate: +op.rotate } : {}) });
        log.push(`image layer ${g.sources[op.source].name || op.source}`); break;
      }
      case 'removeText': { const n = g.overlays.length; g.overlays = g.overlays.filter((o) => (op.id ? o.id !== op.id : op.match && !(o.text || '').toLowerCase().includes(String(op.match).toLowerCase()) && o.type !== op.match)); log.push(`removed ${n - g.overlays.length} text item(s)`); break; }
      case 'logo': g.brand = { ...(g.brand || {}), logo: { ...(g.brand?.logo || {}), ...(op.enabled != null ? { enabled: !!op.enabled } : {}), ...(op.position ? { position: op.position } : {}), ...(op.width ? { width: clamp(+op.width, 0.03, 0.8) } : {}), ...(op.pos ? { pos: op.pos } : op.position ? { pos: undefined } : {}), ...(op.opacity != null ? { opacity: +op.opacity } : {}), ...(op.rotate != null ? { rotate: +op.rotate } : {}), ...(op.grow ? { width: clamp((g.brand?.logo?.width || 0.16) * +op.grow, 0.03, 0.8) } : {}) } }; log.push(`logo ${op.enabled === false ? 'off' : op.position || 'on'}`); break;
      case 'endCard': g.brand = { ...(g.brand || {}), endCard: { ...(g.brand?.endCard || {}), enabled: op.enabled !== false, ...(op.text ? { text: String(op.text).slice(0, 80) } : {}) } }; log.push(`end card ${op.enabled === false ? 'off' : 'on'}`); break;
      case 'mode': if (MODES.includes(op.mode)) g.mode = op.mode; break;
      default: throw new Error(`unknown op "${op.op}"`);
    }
  }
  return { graph: validate(g), log };
}

const describe = (t) => (!t || t === 'all' ? 'whole edit' : t.section ? t.section : t.range ? `${t.range[0]}-${t.range[1]}s` : 'target');

export function findLut(registry, q) {
  if (!registry?.luts?.length || !q) return null;
  const s = String(q).toLowerCase().replace(/luts?\b/g, '').trim();
  const byId = registry.luts.find((l) => l.id === q); if (byId) return byId;
  const words = s.split(/\s+/).filter(Boolean);
  let best = null, bestScore = 0;
  for (const l of registry.luts) {
    const hay = `${l.pack} ${l.name} ${l.fp?.tags?.join(' ')}`.toLowerCase();
    const score = words.reduce((n, w) => n + (hay.includes(w) ? w.length : 0), 0);
    if (score > bestScore) { bestScore = score; best = l; }
  }
  return best;
}

export function placeSfx(s, cutTime, gain = 0.7) {
  // risers and reverse swells end on the cut; hits and whooshes land their peak on it
  const lead = s.category === 'riser' || s.category === 'reverse' ? (s.peakAt ?? s.duration ?? 0) : s.attack || 0;
  return { asset: s.id, start: round(Math.max(0, cutTime - lead)), gain: clamp(+gain || 0.7, 0, 2), category: s.category };
}

/** Split clips inside a target at beat times (keeps source continuity). */
export function splitOnBeats(g, target, which, mark) {
  const times = beatsIn(g, target, which);
  const out = [];
  for (const c of g.clips) {
    const d = clipDur(c), cuts = times.filter((t) => t > c.start + 0.15 && t < c.start + d - 0.15);
    if (!cuts.length) { out.push(c); continue; }
    let s = c.start, i = c.in, n = 0;
    for (const t of [...cuts, c.start + d]) {
      const len = (t - s) * c.speed;
      const part = { ...structuredClone(c), id: `${c.id}.${n++}`, start: round(s), in: round(i), out: round(i + len) };
      mark?.(part); out.push(part); s = t; i += len;
    }
  }
  g.clips = out;
}
