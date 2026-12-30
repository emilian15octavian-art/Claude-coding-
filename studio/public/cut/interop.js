// Send the phone edit to a desktop editor. Two open formats DaVinci Resolve, Premiere Pro, Kdenlive and
// Final Cut read (Resolve: File > Import > Timeline):
//  - OpenTimelineIO .otio (Apache-2.0 format, written here as plain JSON, no library): clips, speed,
//    transitions, music + SFX tracks, text as markers
//  - CMX3600 .edl: the universal fallback (video cuts + dissolves, the clips' own sound on A1, music/voice on A2)
//  - FCPXML 1.10 .fcpxml: Final Cut Pro, DaVinci Resolve and Premiere (via import)
// Media is referenced by file name: in Resolve, point "relink" at the folder with the original clips.
import { layout, clipDur, trDur } from './timeline.js';

const RT = (v, rate) => ({ OTIO_SCHEMA: 'RationalTime.1', rate, value: Math.round(v * rate) }); // whole frames (v9)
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
    vClips.push({ OTIO_SCHEMA: 'Clip.1', name: m?.name || `clip ${i + 1}`, source_range: TR(c.in, Math.max(1 / rate, dur), rate) /* record length; the LinearTimeWarp carries the speed, as OTIO's FCP adapters do */, media_reference: ref(m, rate), effects: eff, markers: [], metadata: { bd316: { zoom: c.zoom, filter: c.filter?.id, x: c.x, y: c.y, scale: c.scale, role: m?.role } } });
    if (td > 0) vClips.push({ OTIO_SCHEMA: 'Transition.1', name: c.transition.name, transition_type: 'SMPTE_Dissolve', in_offset: RT(td / 2, rate), out_offset: RT(td / 2, rate), metadata: { bd316: { glTransition: c.transition.name } } });
  });
  // every audio kind gets its own track(s); overlapping items in one kind spill onto a second track (v9: voice was dropped)
  const TRACK_NAMES = { music: 'Music', sfx: 'SFX', voice: 'Voice', rec: 'Voice-over', tts: 'Voice-over' };
  const aTrack = (kind, items) => {
    const out = []; let t = 0;
    for (const a of items) {
      const m = a.media ? P.media[a.media] : { name: `${a.sfx}.wav` }; const d = a.out != null ? a.out - (a.in || 0) : 1;
      if (a.start > t + 1e-3) out.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: TR(0, a.start - t, rate), effects: [], markers: [], metadata: {} });
      out.push({ OTIO_SCHEMA: 'Clip.1', name: m?.name || kind, source_range: TR(a.in || 0, Math.max(1 / rate, Math.min(d, L.duration - a.start)), rate), media_reference: ref(m, rate), effects: [], markers: [], metadata: { bd316: { vol: a.vol, fadeIn: a.fadeIn, fadeOut: a.fadeOut } } });
      t = a.start + Math.min(d, L.duration - a.start);
    }
    return { OTIO_SCHEMA: 'Track.1', name: kind, kind: 'Audio', children: out, source_range: null, effects: [], markers: [], metadata: {} };
  };
  const audioTracks = [];
  // the clips' own sound (interviews, live takes) as a track under the picture
  { const items = []; P.video.forEach((c, i) => { const m = P.media[c.media]; if (m?.kind === 'video' && m.hasAudio !== false && (c.vol ?? 1) > 0 && !c.cleanVoice) items.push({ start: L.starts[i], in: c.in, out: c.in + (clipDur(c) - trDur(c, P.video[i + 1])) * (c.speed || 1), media: c.media, vol: c.vol }); });
    if (items.length) audioTracks.push(aTrack('Original audio', items)); }
  const kinds = [...new Set(P.audio.filter((a) => !a.mute).map((a) => a.kind))].sort((x, y) => ['voice', 'rec', 'tts', 'music', 'sfx'].indexOf(x) - ['voice', 'rec', 'tts', 'music', 'sfx'].indexOf(y));
  for (const kind of kinds) {
    const lanes = []; for (const a of P.audio.filter((x) => x.kind === kind && !x.mute).sort((x, y) => x.start - y.start)) { const d = a.out != null ? a.out - a.in : 1; let ln = lanes.find((l) => l.end <= a.start + 1e-3); if (!ln) { ln = { end: 0, items: [] }; lanes.push(ln); } ln.items.push(a); ln.end = a.start + d; }
    lanes.forEach((ln, i) => audioTracks.push(aTrack(`${TRACK_NAMES[kind] || kind}${lanes.length > 1 ? ` ${i + 1}` : ''}`, ln.items)));
  }
  const markers = P.text.map((x) => ({ OTIO_SCHEMA: 'Marker.2', name: x.text.slice(0, 80), color: /lyric/.test(x.style) ? 'YELLOW' : 'RED', marked_range: TR(x.start, x.end - x.start, rate), comment: `${x.style} at ${Math.round(x.x * 100)}% ${Math.round(x.y * 100)}%`, metadata: {} }));
  return { OTIO_SCHEMA: 'Timeline.1', name: P.name || 'BD316 Studio edit', global_start_time: RT(0, rate), metadata: { bd316: { aspect: P.aspect, look: P.filter?.id, loudness: P.loudness ?? -14 } },
    tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: [{ OTIO_SCHEMA: 'Track.1', name: 'Video', kind: 'Video', children: vClips, source_range: null, effects: [], markers, metadata: {} }, ...audioTracks], source_range: null, effects: [], markers: [], metadata: {} } };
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
    const ch = m?.kind === 'video' && m.hasAudio !== false && (c.vol ?? 1) > 0 && !c.cleanVoice ? 'B' : 'V'; // B = picture + its own sound (A1)
    if (td > 0) {
      const pOut = sIn[i - 1] + sLen(i - 1);
      lines.push(`${num}  ${reelOf(i - 1).padEnd(8)} V     C        ${tcf(pOut, fps)} ${tcf(pOut, fps)} ${tcf(r0 + rs[i], fps)} ${tcf(r0 + rs[i], fps)}`);
      lines.push(`${num}  ${reelOf(i).padEnd(8)} ${ch.padEnd(5)} D    ${String(Math.min(rs[i + 1] - rs[i], Math.max(1, F(td)))).padStart(3, '0')} ${src} ${rec}`);
    } else lines.push(`${num}  ${reelOf(i).padEnd(8)} ${ch.padEnd(5)} C        ${src} ${rec}`);
    if (sp !== 1) lines.push(`M2   ${reelOf(i).padEnd(8)}       ${(fps * sp).toFixed(1).padStart(5)}                ${tcf(sIn[i], fps)}`);
    if (td > 0) lines.push(`* FROM CLIP NAME: ${P.media[prev.media]?.name || 'missing'}`, `* TO CLIP NAME: ${m?.name || 'missing'}`, ''); else lines.push(`* FROM CLIP NAME: ${m?.name || 'missing'}`, '');
  });
  // music, voice and voice-over on A2 (one lane, in time order; SFX stay in the .otio, CMX3600 has too few channels)
  let end = 0; let k = 0;
  for (const a of P.audio.filter((x) => !x.mute && x.media && x.kind !== 'sfx').sort((x, y) => x.start - y.start)) {
    const m = P.media[a.media]; const st = Math.max(F(a.start), end); const len = Math.min(F((a.out ?? m?.duration ?? 1) - (a.in || 0)) - (st - F(a.start)), rs[n] - st); if (len < 1) continue;
    const si = F(a.in || 0) + (st - F(a.start)); const num = String(ev++).padStart(3, '0'); const reel = `AA${String(++k).padStart(3, '0')}`;
    lines.push(`${num}  ${reel.padEnd(8)} A2    C        ${tcf(si, fps)} ${tcf(si + len, fps)} ${tcf(r0 + st, fps)} ${tcf(r0 + st + len, fps)}`, `* FROM CLIP NAME: ${m?.name || 'missing'}`, ''); end = st + len;
  }
  return lines.join('\n');
}

const xe = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** FCPXML 1.10 (v9): picture on the primary storyline, every audio item as a connected clip below it (lane -1, -2 ...),
 *  times in whole frames. Media is referenced by file name, so relink to the folder with the originals. */
export function toFCPXML(P, { fps = Math.round(P.fps || 30), w = 1080, h = 1920 } = {}) {
  const L = layout(P), F = (t) => Math.max(0, Math.round(t * fps)), T = (f) => `${f}/${fps}s`;
  const ids = new Map(); const assets = []; const rid = () => `r${ids.size + 2}`;
  const asset = (mid) => { if (ids.has(mid)) return ids.get(mid); const m = P.media[mid] || { name: 'missing' }; const id = rid(); ids.set(mid, id);
    const vid = m.kind !== 'audio'; const dur = m.kind === 'image' ? 3600 : m.duration || 1;
    assets.push(`    <asset id="${id}" name="${xe(m.name)}" start="0s" duration="${T(F(dur))}" hasVideo="${vid ? 1 : 0}" hasAudio="${m.kind === 'audio' || (m.kind === 'video' && m.hasAudio !== false) ? 1 : 0}"${vid ? ' format="r1"' : ''} audioSources="1" audioChannels="2"><media-rep kind="original-media" src="${xe(`file:./${encodeURI(m.name || 'missing')}`)}"/></asset>`); return id; };
  const starts = P.video.map((_, i) => F(L.starts[i])); const total = F(L.duration); starts.push(total);
  const spine = P.video.map((c, i) => ({ c, off: starts[i], dur: Math.max(1, starts[i + 1] - starts[i]), src: F(c.in), conn: [] }));
  const lanes = []; // audio lanes, greedy, so overlapping items never share a lane
  for (const a of P.audio.filter((x) => !x.mute && x.media).sort((x, y) => x.start - y.start)) {
    const m = P.media[a.media]; const off = F(a.start); const dur = Math.min(F((a.out ?? m?.duration ?? 1) - (a.in || 0)), total - off); if (dur < 1) continue;
    let ln = lanes.findIndex((e) => e <= off); if (ln < 0) { lanes.push(0); ln = lanes.length - 1; } lanes[ln] = off + dur;
    const host = spine.find((s) => off >= s.off && off < s.off + s.dur) || spine[spine.length - 1]; if (!host) continue;
    const vol = a.vol ?? 1, db = vol > 0 ? (20 * Math.log10(vol)).toFixed(1) : '-96';
    host.conn.push(`          <asset-clip ref="${asset(a.media)}" lane="${-(ln + 1)}" offset="${T(host.src + Math.round((off - host.off) * (host.c.speed || 1)))}" name="${xe(m?.name)}" start="${T(F(a.in || 0))}" duration="${T(dur)}" audioRole="${a.kind === 'music' ? 'music' : a.kind === 'sfx' ? 'effects' : 'dialogue'}"><adjust-volume amount="${db}dB"/></asset-clip>`);
  }
  for (const x of P.text.filter((y) => y.text && !y.hidden)) { const off = F(x.start); const host = spine.find((q) => off >= q.off && off < q.off + q.dur); if (host) host.conn.push(`          <marker start="${T(host.src + Math.round((off - host.off) * (host.c.speed || 1)))}" duration="${T(Math.max(1, F(x.end - x.start)))}" value="${xe(x.text.slice(0, 120))}"/>`); }
  const clipXml = spine.map(({ c, off, dur, src, conn }) => {
    const m = P.media[c.media]; const sp = c.speed || 1; const srcDur = Math.max(1, Math.round(dur * sp));
    const tm = sp !== 1 ? `\n          <timeMap><timept time="0s" value="${T(src)}" interp="linear"/><timept time="${T(dur)}" value="${T(src + srcDur)}" interp="linear"/></timeMap>` : '';
    const mute = m?.kind === 'video' && ((c.vol ?? 1) <= 0 || c.cleanVoice) ? '\n          <adjust-volume amount="-96dB"/>' : '';
    return `        <asset-clip ref="${asset(c.media)}" offset="${T(off)}" name="${xe(m?.name)}" start="${T(src)}" duration="${T(dur)}" format="r1" tcFormat="NDF">${tm}${mute}${conn.length ? `\n${conn.join('\n')}` : ''}\n        </asset-clip>`;
  }).join('\n');
  const name = xe(P.name || 'Studio edit');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat${h}p${fps}" frameDuration="1/${fps}s" width="${w}" height="${h}"/>
${assets.join('\n')}
  </resources>
  <library>
    <event name="${name}">
      <project name="${name}">
        <sequence format="r1" duration="${T(total)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
${clipXml}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}
