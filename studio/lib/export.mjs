// Desktop hand-off: FCPXML 1.10, CMX3600 EDL and OpenTimelineIO, all importable by DaVinci Resolve
// (File > Import > Timeline). .drp is Resolve's own closed archive, so we export these open formats.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { clipDur, timelineDuration } from './graph.mjs';
import { aspectSize } from './util.mjs';
import { toSrt, timelineWords } from './captions.mjs';

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function fcpxml(g, { aspect = g.outputs[0], name = 'BD316 Studio edit', registry } = {}) {
  const fps = g.fps || 30, { w, h } = aspectSize(aspect);
  const rt = (sec) => `${Math.round(sec * fps)}/${fps}s`;
  const total = timelineDuration(g);
  const used = [...new Set([...g.clips.map((c) => c.source), ...(g.music ? [g.music.source] : [])])];
  const ids = Object.fromEntries(used.map((s, i) => [s, `a${i + 2}`]));
  const assets = used.map((s) => {
    const src = g.sources[s];
    const d = src.kind === 'image' ? 3600 : src.duration;
    return `    <asset id="${ids[s]}" name="${xml(src.name)}" start="0s" duration="${rt(d)}" hasVideo="${src.kind !== 'audio' ? 1 : 0}" hasAudio="${src.kind === 'audio' || src.hasAudio ? 1 : 0}" format="r1"${src.kind === 'image' ? '' : ' audioSources="1" audioChannels="2"'}>
      <media-rep kind="original-media" src="${xml(pathToFileURL(src.path).href)}"/>
    </asset>`;
  }).join('\n');
  const lutName = (id) => registry?.luts?.find((l) => l.id === id)?.name;
  const clips = g.clips.map((c) => {
    const d = clipDur(c);
    const retime = c.speed !== 1 ? `\n          <timeMap><timept time="0s" value="${rt(c.in)}" interp="linear"/><timept time="${rt(d)}" value="${rt(c.out)}" interp="linear"/></timeMap>` : '';
    const note = [c.section, c.lut && `LUT ${lutName(c.lut)}`, c.fx?.flash && 'flash', c.fx?.zoomPunch && 'zoom punch', c.ramp && `ramp ${c.ramp.from}-${c.ramp.to}x`].filter(Boolean).join(', ');
    return `        <asset-clip ref="${ids[c.source]}" lane="1" offset="${rt(c.start)}" start="${rt(c.in)}" duration="${rt(d)}" name="${xml(g.sources[c.source].name)}"${g.sources[c.source].hasAudio && g.audio.sourceAudio ? '' : ' audioRole="dialogue" '}>${retime}${note ? `\n          <note>${xml(note)}</note>` : ''}
        </asset-clip>`;
  }).join('\n');
  const music = g.music ? `        <asset-clip ref="${ids[g.music.source]}" lane="-1" offset="0s" start="${rt(g.music.offset || 0)}" duration="${rt(total)}" name="${xml(g.sources[g.music.source].name)}" audioRole="music"/>` : '';
  const off = g.music?.offset || 0;
  const markers = [
    ...(g.music?.sections || []).map((s) => ({ t: s.start - off, v: s.label })),
    ...(g.overlays || []).filter((o) => o.type === 'title').map((o) => ({ t: o.start, v: `TITLE: ${o.text}` })),
    ...((g.meta?.chapters) || []).map((c) => ({ t: c.start, v: `CHAPTER: ${c.title}` })),
  ].filter((m) => m.t >= 0 && m.t < total).map((m) => `        <marker start="${rt(m.t)}" duration="1/${fps}s" value="${xml(m.v)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat${h}p${fps}" frameDuration="1/${fps}s" width="${w}" height="${h}"/>
${assets}
  </resources>
  <library>
    <event name="${xml(name)}">
      <project name="${xml(name)} ${aspect}">
        <sequence format="r1" duration="${rt(total)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
            <gap name="Timeline" offset="0s" start="0s" duration="${rt(total)}">
${markers}
${clips}
${music}
            </gap>
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

const tc = (sec, fps) => {
  let f = Math.round(sec * fps);
  const hh = Math.floor(f / (3600 * fps)); f -= hh * 3600 * fps;
  const mm = Math.floor(f / (60 * fps)); f -= mm * 60 * fps;
  const ss = Math.floor(f / fps); f -= ss * fps;
  return [hh, mm, ss, f].map((v) => String(v).padStart(2, '0')).join(':');
};

export function edl(g, { title = 'BD316 STUDIO' } = {}) {
  const fps = g.fps || 30, base = 3600; // record starts at 01:00:00:00
  const lines = [`TITLE: ${title.toUpperCase().slice(0, 60)}`, 'FCM: NON-DROP FRAME', ''];
  let n = 1;
  for (const c of g.clips) {
    const d = clipDur(c), src = g.sources[c.source];
    const reel = path.basename(src.name, path.extname(src.name)).replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || 'AX';
    lines.push(`${String(n).padStart(3, '0')}  ${reel.padEnd(8)} V     C        ${tc(c.in, fps)} ${tc(c.in + (c.out - c.in), fps)} ${tc(base + c.start, fps)} ${tc(base + c.start + d, fps)}`);
    if (c.speed !== 1) lines.push(`M2   ${reel.padEnd(8)}       ${(fps * c.speed).toFixed(1).padStart(5)}                ${tc(c.in, fps)}`);
    lines.push(`* FROM CLIP NAME: ${src.name}`);
    if (c.lut) lines.push(`* LUT: ${c.lut}`);
    lines.push(''); n++;
  }
  if (g.music) {
    const src = g.sources[g.music.source], total = timelineDuration(g);
    lines.push(`${String(n).padStart(3, '0')}  MUSIC    A     C        ${tc(g.music.offset || 0, fps)} ${tc((g.music.offset || 0) + total, fps)} ${tc(base, fps)} ${tc(base + total, fps)}`);
    lines.push(`* FROM CLIP NAME: ${src.name}`, '');
  }
  return lines.join('\n');
}

export function otio(g, { name = 'BD316 Studio edit' } = {}) {
  const fps = g.fps || 30;
  const R = (v) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: Math.round(v * fps) });
  const range = (s, d) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: R(s), duration: R(d) });
  const ref = (src) => ({ OTIO_SCHEMA: 'ExternalReference.1', target_url: pathToFileURL(src.path).href, available_range: src.kind === 'image' ? null : range(0, src.duration), metadata: {} });
  const video = []; let t = 0;
  for (const c of g.clips) {
    if (c.start - t > 1 / fps) video.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: range(0, c.start - t), effects: [], markers: [], metadata: {} });
    const d = clipDur(c);
    video.push({ OTIO_SCHEMA: 'Clip.2', name: g.sources[c.source].name, source_range: range(c.in, d), media_references: { DEFAULT_MEDIA: ref(g.sources[c.source]) }, active_media_reference_key: 'DEFAULT_MEDIA',
      effects: c.speed !== 1 ? [{ OTIO_SCHEMA: 'LinearTimeWarp.1', name: 'speed', effect_name: 'LinearTimeWarp', time_scalar: c.speed, metadata: {} }] : [],
      markers: [], metadata: { bd316: { section: c.section, fx: c.fx, lut: c.lut, ramp: c.ramp } } });
    t = c.start + d;
  }
  const audio = g.music ? [{ OTIO_SCHEMA: 'Clip.2', name: g.sources[g.music.source].name, source_range: range(g.music.offset || 0, t), media_references: { DEFAULT_MEDIA: ref(g.sources[g.music.source]) }, active_media_reference_key: 'DEFAULT_MEDIA', effects: [], markers: [], metadata: {} }] : [];
  const off = g.music?.offset || 0;
  const markers = (g.music?.sections || []).filter((s) => s.start - off >= 0 && s.start - off < t).map((s) => ({ OTIO_SCHEMA: 'Marker.2', name: s.label, color: 'RED', marked_range: range(s.start - off, 0), comment: '', metadata: {} }));
  return JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name, global_start_time: null, metadata: {},
    tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', source_range: null, effects: [], markers, metadata: {}, children: [
      { OTIO_SCHEMA: 'Track.1', name: 'V1', kind: 'Video', source_range: null, effects: [], markers: [], metadata: {}, children: video },
      { OTIO_SCHEMA: 'Track.1', name: 'A1', kind: 'Audio', source_range: null, effects: [], markers: [], metadata: {}, children: audio },
    ] } }, null, 2);
}

export function srt(g) { return toSrt(timelineWords(g)); }
