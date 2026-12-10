// 🧩 Music templates core (AS-3): 11 recipes that turn a song hook, its beats, the band's own clips and the official
// lyrics into a BD316 timeline document (docs/plans/timeline-schema.md, validated by worker/timeline.js).
// Pure functions, no DOM and no network: the admin UI (templates.js) and tests/templates.test.mjs share this file.
// Pacing comes from research/video-study/BD316-STYLE.md (brain repo): ~2 s verse shots, ~0.5-1 s hook shots,
// at least 60 % of hook cuts on a beat, one grade per song, yellow italic lyric lines. Lyrics are never typed here:
// they come from content-lyrics/ through hooks.json (the band's sheets are the only correct lyrics).

export const ASPECTS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] };

// shot: target shot length in seconds; beatLock: share of cuts that must sit on a beat; lyrics: how T1 shows them;
// layout: full | split (V1 left/top + V2 right/bottom) ; kind: video | image (image = stills, one card per line)
export const TEMPLATES = [
  { id: 'hook-first-drop', n: 1, label: 'Hook-first 3-second riff / chorus drop', kind: 'video', len: 9, shot: 0.6, beatLock: 0.8, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'hook', note: 'Hook at 0:00, punchy cut + zoom on every beat for the first 3 s (hook architecture: one strong idea, silhouette framing).' },
  { id: 'kinetic-lyric', n: 2, label: 'Kinetic lyric spotlight', kind: 'video', len: 15, shot: 2, beatLock: 0.6, lyrics: 'words', layout: 'full', aspect: '9:16', start: 'hook', note: 'Word-by-word lyric reveal over dark performance or texture; long shots so the words lead.' },
  { id: 'studio-raw-cut', n: 3, label: 'Studio / practice raw cut', kind: 'video', len: 20, shot: 2.5, beatLock: 0.4, lyrics: 'none', layout: 'full', aspect: '9:16', start: 'hook', captions: ['Session notes', 'Raw take'], note: 'Unpolished takes, grain, timecode + session note captions (raw alternative energy: fewer effects).' },
  { id: 'story-to-drop', n: 4, label: 'Story → drop teaser', kind: 'video', len: 15, shot: 2, beatLock: 0.6, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'pre', captions: ['Wait for the drop…'], note: 'Behind-the-scenes setup at normal pace, then a hard cut into the chorus at the drop.' },
  { id: 'split-showcase', n: 5, label: 'Split-screen vocal / instrument showcase', kind: 'video', len: 15, shot: 2, beatLock: 0.6, lyrics: 'lines', layout: 'split', aspect: '9:16', start: 'hook', note: 'Vocal on top, instrument below (stacked on 9:16, side by side on 16:9).' },
  { id: 'lyric-cards', n: 6, label: 'Lyric card carousel + square cover promo', kind: 'image', len: 12, shot: 3, beatLock: 0, lyrics: 'cards', layout: 'full', aspect: '1:1', start: 'hook', note: 'One high-contrast lyric card per line (feed carousel), cover art last.' },
  { id: 'open-verse', n: 7, label: 'Open verse / duet / jam prompt', kind: 'video', len: 15, shot: 2, beatLock: 0.6, lyrics: 'lines', layout: 'split', aspect: '9:16', start: 'hook', captions: ['Your turn'], note: 'Band on one side, an empty side + "your turn" cue in the second half (no fake duets).' },
  { id: 'live-energy', n: 8, label: 'Live clip & crowd energy reel', kind: 'video', len: 12, shot: 0.8, beatLock: 0.7, lyrics: 'none', layout: 'full', aspect: '9:16', start: 'hook', captions: ['LIVE'], note: 'Stage-command pacing: hold the wide on the big note, cut on drum fills; real crowd only.' },
  { id: 'ab-variants', n: 9, label: 'Multi-angle A/B variant generator', kind: 'video', len: 9, shot: 0.8, beatLock: 0.7, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'hook', variants: 3, note: 'Same audio, three treatments: different opening shot, framing and lyric style, for A/B tests.' },
  { id: 'release-countdown', n: 10, label: 'Release countdown / drop announcement', kind: 'video', len: 10, shot: 1, beatLock: 0.7, lyrics: 'none', layout: 'full', aspect: '9:16', start: 'hook', captions: ['OUT {date}'], note: 'Bold date card + audio teaser; captions kept inside the platform safe zone.' },
  { id: 'groove-breakdown', n: 11, label: 'Riff / bass groove breakdown', kind: 'video', len: 20, shot: 2.5, beatLock: 0.5, lyrics: 'none', layout: 'full', aspect: '9:16', start: 'hook', captions: ['{t}'], note: 'Focus on one riff or groove with timecode markers per bar.' },
  // 12-15: short music-video formats that keep coming back on Reels / Shorts / TikTok (2025-26). Each one is a structure,
  // filled with the band's own song, footage and sheet lyrics, and must pass the 10-point viral check (viral-core.mjs).
  { id: 'photo-dump', n: 12, label: 'Photo dump on the beat', kind: 'video', len: 8, shot: 0.5, beatLock: 0.9, lyrics: 'none', layout: 'full', aspect: '9:16', start: 'hook', captions: ['{title}'], note: 'One photo per beat on the hook: fast, rhythmic, the band name on screen from frame 1. Best with 8-16 photos from the gallery.' },
  { id: 'pov-text', n: 13, label: 'POV text hook', kind: 'video', len: 10, shot: 1.5, beatLock: 0.6, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'hook', captions: ['{pov}'], note: 'A POV line on screen from 0:00 (write your own in “Hook caption”), the hook plays under it, lyrics follow. Keep the POV short and true to the song.' },
  { id: 'loop-riff', n: 14, label: 'Seamless loop riff', kind: 'video', len: 7, shot: 1, beatLock: 0.8, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'hook', captions: ['{title}'], note: 'A 7-second hook that ends on the beat it started on, so the replay feels endless: replays count as watch time.' },
  { id: 'wait-drop', n: 15, label: 'Wait for the drop (beat switch)', kind: 'video', len: 12, shot: 1.2, beatLock: 0.7, lyrics: 'lines', layout: 'full', aspect: '9:16', start: 'pre', captions: ['Wait for it…'], note: 'Calm build with “Wait for it…” on screen, then the riff drops mid-way with beat-locked cuts and zooms.' },
];

const rt = (frames, fps) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: Math.max(0, Math.round(frames)) });
const range = (startF, durF, fps) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: rt(startF, fps), duration: rt(Math.max(1, Math.round(durF)), fps) });
const clip = (name, url, kind, startF, durF, fps, refMeta = {}, clipMeta = {}) => ({
  OTIO_SCHEMA: 'Clip.1', name, source_range: range(startF, durF, fps),
  media_reference: { OTIO_SCHEMA: 'ExternalReference.1', target_url: url, metadata: { bd316: { kind, ...refMeta } } },
  metadata: { bd316: clipMeta },
});
const title = (name, text, startF, durF, fps, fx = []) => ({
  OTIO_SCHEMA: 'Clip.1', name, source_range: range(startF, durF, fps),
  media_reference: { OTIO_SCHEMA: 'ExternalReference.1', metadata: { bd316: { kind: 'title' } } },
  metadata: { bd316: { text, fx } },
});
const gap = (durF, fps) => ({ OTIO_SCHEMA: 'Gap.1', source_range: range(0, durF, fps) });
const track = (name, kind, children) => ({ OTIO_SCHEMA: 'Track.1', kind, name, children });

// Cut points inside [0, len): beats (relative to the window) chosen so shots stay close to `shot`; when there are not
// enough beats, the rest fall on an even grid. Returns sorted seconds, first cut excluded (0 is the start).
export const cutPoints = (len, shot, beats, beatLock) => {
  const want = Math.max(1, Math.round(len / shot) - 1);
  const inWin = beats.filter((b) => b > 0.15 && b < len - 0.15);
  const cuts = [];
  let last = 0;
  for (const b of inWin) if (b - last >= shot * 0.8) { cuts.push(b); last = b; }
  const onBeat = cuts.length;
  // top up with grid cuts only where no beat cut is near, never dropping below the beat-lock share
  if (cuts.length < want) {
    const maxGrid = beatLock > 0 ? Math.floor(onBeat / beatLock) - onBeat : want - cuts.length;
    for (let t = shot; t < len - 0.2 && maxGrid > 0 && cuts.length < want; t += shot) {
      if (cuts.every((c) => Math.abs(c - t) >= shot * 0.5) && cuts.length - onBeat < maxGrid) cuts.push(+t.toFixed(3));
    }
  }
  cuts.sort((a, b) => a - b);
  // clean loop: a last shot under 0.4 s reads as a glitch when the reel replays, so it joins the shot before it
  while (cuts.length && len - cuts.at(-1) < 0.4) cuts.pop();
  return cuts;
};

// input: { song, master: { drive, duration }, hook: { at, dur, lines, words[] }, beats: [abs seconds], clips: [{ url,
// kind: raw|broll|still, syncOffset?, duration? }], aspect?, fps?, date?, variant? (0..2), lyricsSheet? (text) }
export const build = (templateId, input) => {
  const T = TEMPLATES.find((t) => t.id === templateId);
  if (!T) throw new Error(`unknown template ${templateId}`);
  const fps = input.fps || 25;
  const aspect = input.aspect || T.aspect;
  const [w, h] = ASPECTS[aspect] || ASPECTS['9:16'];
  const v = input.variant || 0;
  const hookAt = input.hook?.at ?? 0;
  const len = Math.min(T.len, input.master?.duration ? input.master.duration - hookAt : T.len);
  // story-to-drop starts 40 % of the length before the hook so the drop lands mid-way
  const winStart = Math.max(0, T.start === 'pre' ? hookAt - len * 0.4 : hookAt + (T.variants ? [0, 0.5, 1][v % 3] : 0));
  const winBeats = (input.beats || []).map((b) => +(b - winStart).toFixed(3)).filter((b) => b >= 0 && b <= len);
  const shot = T.kind === 'image' ? T.shot : (T.variants ? [T.shot, T.shot * 1.5, T.shot * 0.75][v % 3] : T.shot);
  const cuts = T.kind === 'image' ? [] : cutPoints(len, shot, winBeats, T.beatLock);
  const bounds = [0, ...cuts, len];
  const F = (s) => Math.round(s * fps); // shots use F(b) - F(a) from absolute cut times, so rounding never drifts
  const clips = (input.clips || []).filter((c) => c && c.url);
  if (!clips.length) throw new Error('add at least one clip or photo from the gallery');
  const perf = clips.filter((c) => c.kind === 'raw' && typeof c.syncOffset === 'number');
  const other = clips.filter((c) => !perf.includes(c));
  const pick = (pool, i) => pool[(i + v) % pool.length];

  // V1: performance base (lip-synced takes when we have them, else b-roll / stills); V2: second screen or b-roll
  const v1 = [], v2 = [];
  const lines = input.hook?.lines || [];
  if (T.kind === 'image') {
    const cards = Math.max(1, Math.min(lines.length || 1, 10, Math.floor(len / 1.5))); // ≥ 1.5 s to read each card
    const per = len / cards;
    for (let i = 0; i < cards; i++) { const c = pick(clips, i); v1.push(clip(`card-${i + 1}`, c.url, 'still', 0, F(per), fps)); }
  } else {
    for (let i = 0; i < bounds.length - 1; i++) {
      const a = bounds[i], b = bounds[i + 1];
      const usePerf = perf.length && (T.layout === 'split' || i % 2 === 0 || !other.length);
      const c = usePerf ? pick(perf, i) : pick(other.length ? other : clips, i);
      const isRaw = c.kind === 'raw' && typeof c.syncOffset === 'number';
      const room = (c.duration || 10) - (b - a); // seconds of the clip left after this shot: never start so late the shot runs off the end
      const start = isRaw ? F(winStart + a + c.syncOffset) : (room > 0 ? F((i * 1.7) % room) : 0);
      const fx = [];
      if (T.beatLock >= 0.7 && winBeats.some((x) => Math.abs(x - a) < 0.05)) fx.push('beat-zoom');
      if (T.id === 'studio-raw-cut') fx.push('grain');
      v1.push(clip(`shot-${i + 1}`, c.url, isRaw ? 'raw' : (c.kind === 'still' ? 'still' : 'broll'), start, F(b) - F(a), fps, isRaw ? { syncOffset: c.syncOffset } : {}, { fx }));
      if (T.layout === 'split') {
        const open = T.id === 'open-verse' && a >= len / 2;
        if (open) v2.push(gap(F(b) - F(a), fps));
        else { const o = pick(other.length ? other : clips, i + 1); v2.push(clip(`side-${i + 1}`, o.url, o.kind === 'raw' && typeof o.syncOffset === 'number' ? 'raw' : (o.kind === 'still' ? 'still' : 'broll'), o.kind === 'raw' && typeof o.syncOffset === 'number' ? F(winStart + a + o.syncOffset) : 0, F(b) - F(a), fps, o.kind === 'raw' && typeof o.syncOffset === 'number' ? { syncOffset: o.syncOffset } : {}, { fx: ['split'] })); }
      }
    }
  }

  // T1: lyrics, verbatim from the sheet (hooks.json lines/words), timed to the window
  const t1 = [];
  if (T.lyrics !== 'none' && lines.length) {
    const lyricFx = T.lyrics === 'words' ? ['karaoke'] : T.variants ? [['fade'], ['pop'], ['typewriter']][v % 3] : ['fade'];
    if (T.lyrics === 'cards') {
      const nCards = Math.max(1, Math.min(lines.length, 10, Math.floor(len / 1.5)));
      const per = len / nCards;
      lines.slice(0, nCards).forEach((ln, i) => t1.push(title(`card-text-${i + 1}`, ln, 0, F(per), fps, ['card'])));
    } else {
      const words = (input.hook?.words || []).map((x) => ({ ...x, s: x.start - winStart, e: x.end - winStart }));
      let cursor = 0;
      const timed = lines.map((ln, li) => {
        // line timing from its first/last word when word timings exist, else lines spread evenly over the window
        const n = ln.split(/\s+/).length;
        const ws = words.slice(cursor, cursor + n); cursor += n;
        return { ln, n, s: ws.length ? ws[0].s : (len / lines.length) * li, e: ws.length ? ws[ws.length - 1].e : (len / lines.length) * (li + 1) };
      });
      // a line sung too fast to read on its own is stacked with the next one (two sheet lines, verbatim, one block)
      const groups = [];
      for (let i = 0; i < timed.length; i++) {
        const g = { ...timed[i] };
        while (i + 1 < timed.length) {
          const nextS = timed[i + 1].s;
          if (nextS - g.s >= Math.max(0.8, g.n / 4.5) || g.n + timed[i + 1].n > 14) break;
          i++; g.ln += `\n${timed[i].ln}`; g.n += timed[i].n; g.e = Math.max(g.e, timed[i].e);
        }
        groups.push(g);
      }
      // a last line that starts too close to the loop point to be read joins the block before it, or is left to the audio
      while (groups.length) {
        const g = groups.at(-1);
        if (len - Math.max(0, g.s) >= Math.max(0.8, g.n / 4.5)) break;
        groups.pop();
        const p = groups.at(-1);
        if (p && p.n + g.n <= 14 && len - Math.max(0, p.s) >= Math.max(0.8, (p.n + g.n) / 4.5)) { p.ln += `\n${g.ln}`; p.n += g.n; p.e = Math.max(p.e, g.e); break; }
      }
      groups.forEach(({ ln, n, s, e }, li) => {
        // readable: a line stays up for ≥ 0.8 s and ≤ 4.5 words per second, held into the pause before the next line
        const next = groups.slice(li + 1).find((x) => x.s > s)?.s ?? len;
        e = Math.max(e, Math.min(next, s + Math.max(0.8, n / 4.5)));
        s = Math.max(0, s); e = Math.min(len, e);
        if (len - e < 0.15 && len - e > 0) e = len; // never cut a line off a hair before the loop point
        if (e - s < 0.3) return;
        const startF = F(s), used = t1.reduce((acc, x) => acc + (x.source_range?.duration.value || 0), 0);
        if (startF > used) t1.push(gap(startF - used, fps));
        t1.push(title(`lyric-${li + 1}`, ln, 0, F(e) - Math.max(startF, used), fps, lyricFx));
      });
    }
  }
  // T2: non-lyric captions (session notes, LIVE, release date, timecode), never lyrics
  const t2 = [];
  for (const [i, cap] of (T.captions || []).entries()) {
    const text = cap.replace('{title}', input.title || String(input.song || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())).replace('{pov}', input.pov || 'POV: this riff finds you at 2 am').replace('{date}', input.date || 'SOON').replace('{t}', `${Math.floor(winStart / 60)}:${String(Math.floor(winStart % 60)).padStart(2, '0')}`);
    const at = T.id === 'open-verse' ? len / 2 : i * 2;
    if (at > 0) t2.push(gap(F(at), fps));
    t2.push(title(`caption-${i + 1}`, text, 0, F(Math.min(len - at, T.id === 'release-countdown' ? len : 3)), fps, ['caption']));
  }

  const tracks = [track('V1 performance', 'Video', v1)];
  if (v2.length) tracks.push(track('V2 second screen', 'Video', v2));
  if (t1.length) tracks.push(track('T1 lyrics', 'Video', t1));
  if (t2.length) tracks.push(track('T2 captions', 'Video', t2));
  tracks.push(track('A1 master', 'Audio', [clip('master', `drive://${input.master.drive}`, 'raw', F(winStart), F(len), fps)]));
  return {
    OTIO_SCHEMA: 'Timeline.1',
    name: `${input.song}-${T.id}${T.variants ? `-v${(v % 3) + 1}` : ''}-${aspect.replace(':', 'x')}`,
    global_start_time: rt(0, fps),
    metadata: { bd316: {
      schema: 1, song: input.song, master: { drive: input.master.drive, duration: input.master.duration },
      style: 'bd316-v1', template: T.id, canvas: { w, h, fps },
      beats: winBeats, sections: [{ name: T.start === 'pre' ? 'story' : 'hook', start: 0, end: +len.toFixed(3) }], credits: [],
    } },
    tracks: { OTIO_SCHEMA: 'Stack.1', children: tracks },
  };
};

// Template 9: three treatments of the same audio window
export const variants = (input) => [0, 1, 2].map((variant) => build('ab-variants', { ...input, variant }));

// Share of V1 cuts that land on a beat (± 60 ms): the BD316-STYLE target is ≥ 0.6 on hooks
export const beatShare = (doc) => {
  const fps = doc.metadata.bd316.canvas.fps, beats = doc.metadata.bd316.beats || [];
  const v1 = doc.tracks.children.find((t) => /^V1/.test(t.name));
  let t = 0; const cuts = [];
  for (const c of v1.children) { if (t > 0) cuts.push(t / fps); t += c.source_range.duration.value; }
  if (!cuts.length) return 1;
  return cuts.filter((c) => beats.some((b) => Math.abs(b - c) <= 0.06)).length / cuts.length;
};
