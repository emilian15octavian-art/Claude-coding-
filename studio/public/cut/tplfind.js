// Template finder (v9): find the right template by words, by the song, or by a reference video.
//  - searchTemplates: plain words ("fast lyric chorus", "talking", "long cinematic", "dark") with
//    synonyms that map to what a template does (pace, text, sound, length, look)
//  - songFit: how well a template's pace suits a song's tempo and energy
//  - matchReference / templateFromReference: measure a reference video's cut rhythm and colour on the
//    phone, then rank our templates against it or build a new template in that style

const SYN = {
  fast: (t) => (t.beats || 4) <= 2, quick: (t) => (t.beats || 4) <= 2, hype: (t) => (t.beats || 4) <= 2, energetic: (t) => (t.beats || 4) <= 2,
  slow: (t) => (t.beats || 4) >= 8, calm: (t) => (t.beats || 4) >= 8, chill: (t) => (t.beats || 4) >= 8, cinematic: (t) => (t.beats || 4) >= 6 || /cinema|film/i.test(`${t.name} ${t.desc}`),
  lyric: (t) => !!t.lyrics || /lyric/i.test(`${t.name} ${t.desc}`), lyrics: (t) => !!t.lyrics || /lyric/i.test(`${t.name} ${t.desc}`), karaoke: (t) => !!t.lyrics,
  talk: (t) => (t.keepAudio ?? 0) >= 0.5 || /talk|podcast|interview|vlog/i.test(`${t.name} ${t.desc}`), talking: (t) => (t.keepAudio ?? 0) >= 0.5 || /talk|podcast|interview|vlog/i.test(`${t.name} ${t.desc}`), podcast: (t) => (t.keepAudio ?? 0) >= 0.5, vlog: (t) => t.cat?.includes('vlog'),
  long: (t) => t.cat?.includes('long'), short: (t) => !t.cat?.includes('long'), youtube: (t) => t.cat?.includes('long') || t.aspect === '16:9', reel: (t) => t.aspect !== '16:9', tiktok: (t) => t.aspect !== '16:9',
  dark: (t) => /moody|dark|noir|night|cyber|metal/i.test(`${t.filter} ${t.name} ${t.desc}`), moody: (t) => /moody|dark|noir/i.test(`${t.filter} ${t.name} ${t.desc}`),
  bright: (t) => /warm|bright|summer|clean|pop/i.test(`${t.filter} ${t.name} ${t.desc}`), retro: (t) => /retro|vintage|vhs|film/i.test(`${t.filter} ${t.name} ${t.desc}`),
  glitch: (t) => (t.fx || []).some((f) => /glitch|rgb|vhs/.test(f)), flash: (t) => (t.fx || []).some((f) => /flash|strobe/.test(f)), shake: (t) => (t.fx || []).some((f) => /shake|handheld/.test(f)),
  metal: (t) => /metal|heavy|aggressive/i.test(`${t.name} ${t.desc}`) || (t.beats || 4) <= 2, photos: (t) => t.cat?.includes('viral') || /photo|slideshow/i.test(`${t.name} ${t.desc}`),
};

const words = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9:]+/).filter((w) => w.length > 1);

/** Rank templates for a free-text query. Every query word must hit the text or a synonym rule. */
export function searchTemplates(list, query) {
  const q = words(query); if (!q.length) return list.slice();
  const out = [];
  for (const t of list) {
    const hay = words(`${t.name} ${t.desc} ${(t.cat || []).join(' ')} ${t.filter || ''} ${(t.fx || []).join(' ')} ${t.aspect || ''} ${t.id}`);
    let score = 0, all = true;
    for (const w of q) {
      const inName = words(t.name).some((x) => x.startsWith(w)), inText = hay.some((x) => x.startsWith(w) || (w.length > 4 && x.includes(w))), rule = SYN[w]?.(t);
      if (inName) score += 3; else if (inText) score += 2; else if (rule) score += 1.5; else all = false;
    }
    if (all && score > 0) out.push({ t, score });
  }
  return out.sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name)).map((x) => x.t);
}

/** 0..1: how well a template's cut pace suits a song (tempo, energy, length). */
export function songFit(t, an) {
  if (!an?.bpm) return 0.5;
  const shot = (60 / an.bpm) * (t.beats || 4); // seconds per cut at this tempo
  const energy = an.energy ?? (an.sections?.filter((s) => /chorus|drop/.test(s.label)).length ? 0.7 : 0.5);
  const ideal = energy > 0.65 ? 1.2 : energy > 0.45 ? 2.2 : 3.5; // energetic songs want shorter shots
  let f = Math.exp(-((Math.log(shot / ideal)) ** 2) / 0.5);
  const len = an.duration || 0; if (len > 240 && t.cat?.includes('long')) f += 0.2; if (len && len < 70 && t.cat?.includes('long')) f -= 0.4;
  return Math.max(0, Math.min(1, f));
}

/** Measured reference: per-frame picture differences (0..1) sampled at `fps`, plus mean colour stats. */
export function refFromSeries(diffs, fps, { bright = 0.5, sat = 0.4, warm = 0, aspect = '9:16' } = {}) {
  const dur = diffs.length / fps; if (dur < 1) return null;
  const sorted = Float32Array.from(diffs).sort(), med = sorted[Math.floor(sorted.length / 2)] || 0;
  const thr = Math.max(0.22, med * 4); const cuts = [];
  for (let i = 1; i < diffs.length - 1; i++) if (diffs[i] > thr && diffs[i] >= diffs[i - 1] && diffs[i] >= diffs[i + 1] && (!cuts.length || i - cuts.at(-1) >= fps * 0.25)) cuts.push(i);
  const shots = [cuts[0] ?? diffs.length, ...cuts.slice(1).map((c, k) => c - cuts[k])].map((n) => n / fps);
  const avgShot = shots.length ? shots.reduce((a, b) => a + b, 0) / shots.length : dur;
  return { duration: +dur.toFixed(2), cuts: cuts.length, cutsPerMin: +(cuts.length / (dur / 60)).toFixed(1), avgShot: +avgShot.toFixed(2), cutTimes: cuts.map((c) => +(c / fps).toFixed(2)), bright, sat, warm, aspect };
}

const lookOf = (r) => (r.sat < 0.12 ? 'bw' : r.bright < 0.32 ? (r.warm < 0 ? 'cyber' : 'moody') : r.warm > 0.06 ? 'warm' : r.sat > 0.5 ? 'punch' : 'teal-orange');

/** Rank templates by how close their pace (at `bpm`) and look are to a measured reference. */
export function matchReference(list, ref, bpm = 120) {
  const look = lookOf(ref);
  return list.map((t) => {
    const shot = (60 / bpm) * (t.beats || 4); let d = Math.abs(Math.log(shot / Math.max(0.3, ref.avgShot)));
    if (t.filter && t.filter === look) d -= 0.3; if ((ref.aspect === '16:9') !== (t.aspect === '16:9')) d += 0.4;
    return { t, d };
  }).sort((a, b) => a.d - b.d).map((x) => x.t);
}

/** A new template that cuts like the reference (pace snapped to beats, look from its colour). */
export function templateFromReference(ref, bpm = 120, name = 'Like my reference') {
  const beat = 60 / bpm, beats = [1, 2, 4, 8, 16].reduce((b, n) => (Math.abs(n * beat - ref.avgShot) < Math.abs(b * beat - ref.avgShot) ? n : b), 4);
  const fast = beats <= 2;
  return {
    id: `ref-${Date.now().toString(36)}`, name, cat: ['foryou', 'mine'], desc: `Cuts every ${beats} beat${beats > 1 ? 's' : ''} like your reference (${ref.cutsPerMin} cuts/min, ${ref.avgShot}s shots), ${lookOf(ref)} look.`,
    beats, fx: fast ? ['punch', 'flash'] : ['push'], tr: fast ? ['cut', 'cut', 'whip'] : ['cut', 'dissolve'], filter: lookOf(ref), zoom: fast ? ['punch', 'crash-zoom', 'handheld'] : ['push', 'drift', 'dolly-zoom'],
    sfx: fast ? { cuts: 'hit' } : {}, aspect: ref.aspect || '9:16', color: ['#e5383b', '#111'], fromReference: { cutsPerMin: ref.cutsPerMin, avgShot: ref.avgShot },
  };
}
