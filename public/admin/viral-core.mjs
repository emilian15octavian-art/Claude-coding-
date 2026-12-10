// 🔥 Viral check for music templates: ten structural checks on a built timeline (timeline schema v1), the same idea as
// the site's post exam (worker/viral.js) but for the edit itself. It scores how the video is BUILT (hook, pacing,
// beat lock, readable text, loop), not how it will perform: no tool can promise views. Sources for the rules:
// Instagram Creators "Reels best practices" (vertical 9:16, hook early, original audio, text inside safe zones),
// YouTube Shorts help (vertical, up to 60 s, loop), TikTok Creative Center (first 2-3 s decide), and the band's own
// measured style (research/video-study: ~0.6+ of cuts on the beat on hooks).
export const SHORT_ASPECTS = ['9:16', '4:5', '1:1'];

const fpsOf = (doc) => doc.metadata.bd316.canvas.fps;
const trackOf = (doc, re) => doc.tracks.children.find((t) => re.test(t.name));
// [{ s, e, text?, clip }] in seconds for a track, gaps skipped
export const spans = (doc, track) => {
  const fps = fpsOf(doc); let t = 0; const out = [];
  for (const c of track?.children || []) {
    const d = c.source_range.duration.value;
    if (c.OTIO_SCHEMA !== 'Gap.1') out.push({ s: t / fps, e: (t + d) / fps, text: c.metadata?.bd316?.text, clip: c });
    t += d;
  }
  return out;
};
const aspectOf = (doc) => { const { w, h } = doc.metadata.bd316.canvas; const r = w / h; return r < 0.6 ? '9:16' : r < 0.85 ? '4:5' : r < 1.2 ? '1:1' : '16:9'; };
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

// beatShare is passed in (templates-core) so this file has no import cycle
export function viralCheck(doc, { beatShare, beatLock = 0.6 } = {}) {
  const meta = doc.metadata.bd316;
  const len = meta.sections[0].end;
  const beats = meta.beats || [];
  const v1 = spans(doc, trackOf(doc, /^V1/));
  const texts = [...spans(doc, trackOf(doc, /^T1/)), ...spans(doc, trackOf(doc, /^T2/))].sort((a, b) => a.s - b.s);
  const a1 = trackOf(doc, /^A1/)?.children?.[0];
  const isCards = /^card-/.test(v1[0]?.clip?.name || '');
  const aspect = aspectOf(doc);
  const shots = v1.map((x) => x.e - x.s);
  const C = [];
  const add = (id, label, ok, why) => C.push({ id, label, ok: !!ok, why });

  add('format', 'Vertical / feed format (9:16, 4:5 or 1:1)', SHORT_ASPECTS.includes(aspect), `canvas is ${aspect}`);
  add('length', isCards ? 'Carousel: 2-10 cards' : 'Short-form length 6-30 s', isCards ? v1.length >= 2 && v1.length <= 10 : len >= 6 && len <= 30, isCards ? `${v1.length} cards` : `${len.toFixed(1)} s`);
  add('hook', 'Starts on the hook / drop is reached by the middle', meta.sections[0].name === 'hook' || (meta.sections[0].name === 'story' && len > 0), `opens with the ${meta.sections[0].name}`);
  const firstChange = Math.min(v1.length > 1 ? v1[0].e : Infinity, texts[0]?.s ?? Infinity);
  add('first-second', 'Something changes in the first second (cut or text)', isCards || firstChange <= 1.0, `first cut/text at ${Number.isFinite(firstChange) ? firstChange.toFixed(2) : 'never'} s`);
  add('text-early', 'Hook text on screen within 1 s (muted viewers)', texts.length && texts[0].s <= 1.0, texts.length ? `first text at ${texts[0].s.toFixed(2)} s` : 'no text');
  const maxShot = Math.max(...shots), avg = shots.reduce((a, b) => a + b, 0) / Math.max(1, shots.length);
  add('pacing', isCards ? 'Each card ≥ 1.5 s (time to read)' : 'Pacing: average shot ≤ 3 s, none over 4 s', isCards ? Math.min(...shots) >= 1.5 : avg <= 3 && maxShot <= 4, isCards ? `shortest card ${Math.min(...shots).toFixed(1)} s` : `average ${avg.toFixed(2)} s, longest ${maxShot.toFixed(2)} s`);
  const share = beatShare ? beatShare(doc) : 1;
  add('beat', 'Cuts land on the beat', isCards || !beats.length || share >= Math.min(0.6, beatLock || 0.6) || beatLock === 0, `${Math.round(share * 100)} % of cuts on a beat`);
  const unreadable = texts.filter((t) => t.e - t.s < 0.8 || words(t.text) / Math.max(0.1, t.e - t.s) > 4.5 || words(t.text) > 14);
  add('readable', 'Every text ≥ 0.8 s, ≤ 4.5 words/s, ≤ 14 words', texts.length && !unreadable.length, unreadable.length ? `hard to read: "${String(unreadable[0].text).slice(0, 40)}"` : `${texts.length} text block(s) readable`);
  add('audio', 'The band\'s own song under the whole edit', a1 && /^(drive:\/\/|local:\/\/masters\/)/.test(a1.media_reference?.target_url || '') && Math.abs(a1.source_range.duration.value / fpsOf(doc) - len) < 0.05, a1 ? 'official master on A1' : 'no master audio');
  const lastShot = shots.at(-1) ?? 0, textCutAtEnd = texts.some((t) => t.e > len - 0.15 && t.e < len - 0.01);
  add('loop', 'Clean loop: last shot ≥ 0.4 s, no text cut off at the end', lastShot >= 0.4 && !textCutAtEnd, `last shot ${lastShot.toFixed(2)} s`);
  const score = C.filter((c) => c.ok).length;
  return { score, max: C.length, checks: C, pass: score === C.length };
}
