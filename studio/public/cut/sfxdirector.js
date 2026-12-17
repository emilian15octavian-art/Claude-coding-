// SFX Director: every sound has a job. Risers END on the drop, impacts hit the drop downbeat,
// reverses pull into a new section, whooshes ride moving transitions, glitches sit on glitch
// cuts, shutters on photo cuts, a drone under a long intro. Sounds come from your packs (Drive
// "All Sound Effects In One Download" via PC or phone import) by category, else the built-ins.
// Density is capped so a 6-minute video doesn't turn into a sound-effects demo.
import { layout, uid } from './timeline.js';
import { SFX_LIST } from './sfx.js';

const MOVING = new Set(['WhipPan', 'Directional', 'WhipSpin', 'CrossZoom', 'DefocusBlur', 'CameraShake']);
const durOf = (s) => s?.media?.duration || s?.dur || SFX_LIST.find((x) => x.id === s?.id)?.dur || 1;

/** Audio item for a bank entry {id, builtin} | {media}. */
function item(s, start, vol, role) {
  if (s.media) return { id: uid('a'), kind: 'sfx', media: s.media.id, start: +start.toFixed(3), in: 0, out: +s.media.duration.toFixed(3), vol, role };
  return { id: uid('a'), kind: 'sfx', sfx: s.id, start: +start.toFixed(3), vol, role };
}

/**
 * p: project (video laid out); an: song analysis; win: {start, end}; bank: role -> sound (pickSfxBank).
 * level: 'subtle' | 'normal' | 'heavy'. Returns counts by role.
 */
export function placeSfxArc(p, { an, win = { start: 0, end: 0 }, bank, level = 'normal' } = {}) {
  const L = layout(p); const len = L.duration; const out = []; const counts = {};
  const gapFor = { subtle: 9, normal: 4.5, heavy: 2.2 }[level] || 4.5;
  const cap = Math.round(len / gapFor) + 3;
  const last = {}; const free = (role, t, gap) => (last[role] === undefined || t - last[role] >= gap);
  const add = (role, t, vol, gap = gapFor) => {
    const s = bank?.[role]; if (!s || t < 0 || t >= len - 0.05 || !free(role, t, gap)) return;
    if (s.media) p.media[s.media.id] = s.media;
    out.push(item(s, t, vol, role)); last[role] = t; counts[role] = (counts[role] || 0) + 1;
  };
  for (const a of p.audio.filter((x) => x.role)) p.audio.splice(p.audio.indexOf(a), 1); // re-run replaces the old arc
  const ws = win.start || 0;
  const secs = (an?.sections || []).filter((s) => s.start > ws + 0.5 && s.start < (win.end || ws + len) - 0.5).map((s) => ({ ...s, t: s.start - ws }));
  // section starts: riser/impact into high-energy sections, a reverse into the others
  for (const s of secs) {
    if (['chorus', 'drop', 'solo'].includes(s.label)) {
      add('riser', s.t - Math.min(4, durOf(bank?.riser)), 0.55, 6);
      add('impact', s.t, 0.8, 6);
      if (level !== 'subtle') add('sub', s.t, 0.6, 12);
    } else add('reverse', s.t - Math.min(2, durOf(bank?.reverse)), 0.45, 8);
  }
  // a long intro gets a low drone bed (quiet; ends before the first section change)
  const intro = an?.sections?.find((s) => s.label === 'intro' && s.end - s.start > 4 && s.end > ws);
  if (intro && intro.start <= ws + 0.5) add('drone', 0, 0.3, 999);
  // transitions and clip types
  p.video.forEach((c, i) => {
    const t = L.starts[i];
    if (i > 0 && c.kind === 'image') add('shutter', t, 0.5, gapFor * 0.8);
    const tr = p.video[i - 1]?.transition?.name;
    if (i > 0 && tr === 'GlitchDisplace') add('glitch', t - 0.1, 0.45, gapFor * 0.8);
    else if (i > 0 && MOVING.has(tr)) add('whoosh', t - 0.2, 0.45, gapFor);
  });
  for (const e of p.effects.filter((x) => x.type === 'glitch')) add('glitch', e.start, 0.4, gapFor);
  // density cap: keep the section sounds (they carry the structure), thin the rest evenly
  out.sort((a, b) => a.start - b.start);
  const core = new Set(['riser', 'impact', 'reverse', 'drone', 'sub']);
  let keep = out;
  if (out.length > cap) {
    const extra = out.filter((x) => !core.has(x.role)); const room = Math.max(0, cap - (out.length - extra.length));
    const step = extra.length / Math.max(1, room); const kept = new Set(extra.filter((_, i) => room && Math.floor(i % step) === 0).slice(0, room));
    keep = out.filter((x) => core.has(x.role) || kept.has(x));
  }
  for (const k of Object.keys(counts)) counts[k] = keep.filter((x) => x.role === k).length;
  p.audio.push(...keep); p.sfxArc = level;
  return { counts, total: keep.length, cap };
}
