// Send the phone edit to a desktop editor. Two open formats DaVinci Resolve, Premiere Pro, Kdenlive and
// Final Cut read (Resolve: File > Import > Timeline):
//  - OpenTimelineIO .otio (Apache-2.0 format, written here as plain JSON, no library): clips, speed,
//    transitions, music + SFX tracks, text as markers
//  - CMX3600 .edl: the universal fallback (video cuts + dissolves)
// Media is referenced by file name: in Resolve, point "relink" at the folder with the original clips.
import { layout, clipDur, trDur } from './timeline.js';

const RT = (v, rate) => ({ OTIO_SCHEMA: 'RationalTime.1', rate, value: Math.round(v * rate * 1000) / 1000 });
const TR = (start, dur, rate) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: RT(start, rate), duration: RT(dur, rate) });
const ref = (m, rate) => ({ OTIO_SCHEMA: 'ExternalReference.1', target_url: m?.name || 'missing', available_range: m?.duration ? TR(0, m.duration, rate) : null, metadata: {} });

/** OpenTimelineIO JSON of a project. */
export function toOTIO(P, { rate = P.fps || 30 } = {}) {
  const L = layout(P);
  const vClips = [];
  P.video.forEach((c, i) => {
    const m = P.media[c.media]; const next = P.video[i + 1]; const td = trDur(c, next);
    const dur = clipDur(c) - td; // the overlap is carried by the transition
    const eff = c.speed && c.speed !== 1 ? [{ OTIO_SCHEMA: 'LinearTimeWarp.1', name: 'speed', effect_name: 'LinearTimeWarp', time_scalar: c.speed, metadata: {} }] : [];
    vClips.push({ OTIO_SCHEMA: 'Clip.1', name: m?.name || `clip ${i + 1}`, source_range: TR(c.in, Math.max(1 / rate, dur * (c.speed || 1)), rate), media_reference: ref(m, rate), effects: eff, markers: [], metadata: { bd316: { zoom: c.zoom, filter: c.filter?.id, x: c.x, y: c.y, scale: c.scale, role: m?.role } } });
    if (td > 0) vClips.push({ OTIO_SCHEMA: 'Transition.1', name: c.transition.name, transition_type: 'SMPTE_Dissolve', in_offset: RT(td / 2, rate), out_offset: RT(td / 2, rate), metadata: { bd316: { glTransition: c.transition.name } } });
  });
  const aTrack = (kind) => {
    const items = P.audio.filter((a) => a.kind === kind).sort((a, b) => a.start - b.start); const out = []; let t = 0;
    for (const a of items) {
      const m = a.media ? P.media[a.media] : { name: `${a.sfx}.wav` }; const d = a.out != null ? a.out - a.in : 1;
      if (a.start > t + 1e-3) out.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: TR(0, a.start - t, rate), effects: [], markers: [], metadata: {} });
      out.push({ OTIO_SCHEMA: 'Clip.1', name: m?.name || kind, source_range: TR(a.in || 0, Math.max(1 / rate, Math.min(d, L.duration - a.start)), rate), media_reference: ref(m, rate), effects: [], markers: [], metadata: { bd316: { vol: a.vol, fadeIn: a.fadeIn, fadeOut: a.fadeOut } } });
      t = a.start + Math.min(d, L.duration - a.start);
    }
    return { OTIO_SCHEMA: 'Track.1', name: kind === 'music' ? 'Music' : 'SFX', kind: 'Audio', children: out, source_range: null, effects: [], markers: [], metadata: {} };
  };
  const markers = P.text.map((x) => ({ OTIO_SCHEMA: 'Marker.2', name: x.text.slice(0, 80), color: /lyric/.test(x.style) ? 'YELLOW' : 'RED', marked_range: TR(x.start, x.end - x.start, rate), comment: `${x.style} at ${Math.round(x.x * 100)}% ${Math.round(x.y * 100)}%`, metadata: {} }));
  return { OTIO_SCHEMA: 'Timeline.1', name: P.name || 'BD316 Studio edit', global_start_time: RT(0, rate), metadata: { bd316: { aspect: P.aspect, look: P.filter?.id, loudness: P.loudness ?? -14 } },
    tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: [{ OTIO_SCHEMA: 'Track.1', name: 'Video', kind: 'Video', children: vClips, source_range: null, effects: [], markers, metadata: {} }, aTrack('music'), aTrack('sfx')], source_range: null, effects: [], markers: [], metadata: {} } };
}

const tcf = (f, fps) => { const ff = f % fps, s = Math.floor(f / fps); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, ff].map((n) => String(n).padStart(2, '0')).join(':'); };
/** CMX3600 EDL (video track): cuts and dissolves, with clip names for relinking. All maths in whole frames, so
 *  source and record lengths always match (strict readers such as the OTIO cmx_3600 adapter reject a 1-frame drift). */
export function toEDL(P, { fps = Math.round(P.fps || 30) } = {}) {
  const L = layout(P); const lines = [`TITLE: ${(P.name || 'BD316 Studio edit').replace(/[^\w .-]/g, '').slice(0, 60)}`, 'FCM: NON-DROP FRAME', ''];
  // record ranges tile the timeline: clip i owns [start_i, start_i+1). A dissolve is the standard pair:
  // a zero-length "C" line of the outgoing reel, then the incoming reel's "D nnn" line.
  let ev = 1; const r0 = 3600 * fps; const n = P.video.length; const reelOf = (i) => `AX${String(i + 1).padStart(3, '0')}`;
  const F = (t) => Math.round(t * fps); const rs = P.video.map((_, i) => F(L.starts[i])); rs.push(Math.max(rs[n - 1] + 1, F(L.duration)));
  const sIn = P.video.map((c) => F(c.in));
  const sLen = (i) => Math.max(1, Math.round((rs[i + 1] - rs[i]) * (P.video[i].speed || 1)));
  P.video.forEach((c, i) => {
    const m = P.media[c.media]; const sp = c.speed || 1; const prev = P.video[i - 1]; const td = prev ? trDur(prev, c) : 0; const num = String(ev++).padStart(3, '0');
    const rec = `${tcf(r0 + rs[i], fps)} ${tcf(r0 + rs[i + 1], fps)}`; const src = `${tcf(sIn[i], fps)} ${tcf(sIn[i] + sLen(i), fps)}`;
    if (td > 0) {
      const pOut = sIn[i - 1] + sLen(i - 1);
      lines.push(`${num}  ${reelOf(i - 1).padEnd(8)} V     C        ${tcf(pOut, fps)} ${tcf(pOut, fps)} ${tcf(r0 + rs[i], fps)} ${tcf(r0 + rs[i], fps)}`);
      lines.push(`${num}  ${reelOf(i).padEnd(8)} V     D    ${String(Math.min(rs[i + 1] - rs[i], Math.max(1, F(td)))).padStart(3, '0')} ${src} ${rec}`);
    } else lines.push(`${num}  ${reelOf(i).padEnd(8)} V     C        ${src} ${rec}`);
    if (sp !== 1) lines.push(`M2   ${reelOf(i).padEnd(8)}       ${(fps * sp).toFixed(1).padStart(5)}                ${tcf(sIn[i], fps)}`);
    if (td > 0) lines.push(`* FROM CLIP NAME: ${P.media[prev.media]?.name || 'missing'}`, `* TO CLIP NAME: ${m?.name || 'missing'}`, ''); else lines.push(`* FROM CLIP NAME: ${m?.name || 'missing'}`, '');
  });
  return lines.join('\n');
}
