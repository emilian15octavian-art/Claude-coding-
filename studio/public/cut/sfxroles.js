// Sound-effect categories and the job each one does in an edit. Shared by the phone and the PC
// worker so a WAV from "All Sound Effects In One Download" lands in the same place on both.
// Order matters: the first match wins ("Reverse Impacts Fly by" is a reverse, not a hit).
export const SFX_CATS = [
  ['reverse', /reverse|rev.?(hit|impact|cymbal|swell)|suck|inhale/i],
  ['drone', /drone|ambien|atmos|pad|texture|room.?tone|wind\b/i],
  ['riser', /rise|riser|uplift|build|sweep.?up|swell|tension|zoom.?in/i],
  ['hit', /hit|impact|boom|slam|punch|thud|stomp|braam|cinematic.?hit/i],
  ['whoosh', /whoosh|swoosh|swish|woosh|pass|swipe|transition|zoom.?out|flow|fly.?by/i],
  ['shutter', /camera|shutter|cam\b|cam.?shot|photo|flash.?bulb|paparazzi|focus/i],
  ['glitch', /glitch|stutter|digital|error|data|bit.?crush|static|robotic|machine/i],
  ['bass-drop', /drop|sub|808|bass|low.?end|rumble/i],
  ['crackle', /vinyl|crackle|film|dust|hiss|projector|tape/i],
  ['click', /click|ui|pop|tick|snap/i],
];
export const sfxCategory = (name) => (SFX_CATS.find(([, re]) => re.test(name)) || ['other'])[0];

// Role in the edit -> categories that can play it (first available wins), built-in fallback id.
export const SFX_ROLES = {
  riser: { cats: ['riser', 'reverse'], builtin: 'riser', lead: true },      // ends ON the drop
  impact: { cats: ['hit', 'bass-drop'], builtin: 'impact' },               // on the drop downbeat
  whoosh: { cats: ['whoosh'], builtin: 'whoosh' },                         // on moving transitions
  glitch: { cats: ['glitch'], builtin: 'glitch' },                         // on glitch cuts / fx
  shutter: { cats: ['shutter', 'click'], builtin: 'shutter' },             // on photo cuts
  reverse: { cats: ['reverse', 'riser'], builtin: 'reverse-whoosh', lead: true }, // into a new section
  drone: { cats: ['drone'], builtin: 'rumble' },                           // under the intro
  sub: { cats: ['bass-drop', 'hit'], builtin: 'sub-drop' },                // chorus / chapter starts
};

/** Pick one sound per role from a bank [{id, category, dur?, peakAt?}] (deterministic by seed). */
export function pickSfxBank(bank, seed = 1) {
  const out = {};
  for (const [role, r] of Object.entries(SFX_ROLES)) {
    let pool = [];
    for (const c of r.cats) { pool = bank.filter((s) => s.category === c); if (pool.length) break; }
    out[role] = pool.length ? pool[(seed * 7 + role.length * 13) % pool.length] : { id: r.builtin, builtin: true };
  }
  return out;
}
