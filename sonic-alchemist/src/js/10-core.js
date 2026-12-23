/* =====================================================================
   THE SONIC ALCHEMIST — core: utilities, state, audio engine
   ===================================================================== */
const $ = (id) => document.getElementById(id);
// Expected, harmless failures (stopping an already-stopped audio node, storage blocked in private mode...).
// Logged at debug level so they stay visible in DevTools without alarming the user.
function ignoreErr(e, why) { if (typeof console !== 'undefined' && console.debug) console.debug('[sonic-alchemist] ignored' + (why ? ' (' + why + ')' : '') + ':', e && e.message ? e.message : e); }
const el = (tag, attrs, html) => {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'text') e.textContent = attrs[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else e.setAttribute(k, attrs[k]);
  }
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const DEGREE_NAMES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
const pc = (m) => ((m % 12) + 12) % 12;
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
let SPELL = NOTE_NAMES.slice();
function spellFor(root, scale) {
  const iv = (typeof SCALES !== 'undefined' && SCALES[scale]) ? SCALES[scale].iv : [0, 2, 4, 5, 7, 9, 11];
  const letters = (names) => new Set(iv.map((i) => names[pc(root + i)][0])).size;
  const sh = letters(SHARPS), fl = letters(FLATS);
  let base = sh > fl ? SHARPS : fl > sh ? FLATS : ([1, 3, 5, 8, 10].includes(pc(root)) ? FLATS : SHARPS);
  if (pc(root) === 6 && base === FLATS && sh === fl) base = SHARPS;
  const out = NOTE_NAMES.slice(); iv.forEach((i) => { const p = pc(root + i); out[p] = base[p]; });
  if (iv.length !== 7) return out;
  // Seven-note scales: one letter per degree (Eb minor has Cb, F# major has E#, G# harmonic minor has F##).
  // Try the sharp and the flat name of the root and keep the spelling with fewer accidentals.
  let best = null;
  for (const rn of new Set([SHARPS[pc(root)], FLATS[pc(root)]])) {
    const L = LETTERS.indexOf(rn[0]); let cost = 0; const names = [];
    iv.forEach((i, k) => { const li = (L + k) % 7, d = ((pc(root + i) - LETTER_PC[li]) % 12 + 18) % 12 - 6; cost += Math.abs(d); names.push([pc(root + i), LETTERS[li] + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d))]); });
    const prefFlat = [1, 3, 5, 8, 10].includes(pc(root)) && pc(root) !== 6;
    if (!best || cost < best.cost || (cost === best.cost && prefFlat === rn.includes('b'))) best = { cost, names };
  }
  best.names.forEach(([p, n]) => { out[p] = n; });
  return out;
}
function updateSpell() { SPELL = spellFor(S.root, S.scale); }
const LETTERS = 'CDEFGAB', LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
// Octave follows the letter, so Cb4 is the B3 key and B#3 is the C4 key.
function noteName(m, names) {
  const n = (names || SPELL)[pc(m)]; let o = Math.floor(m / 12) - 1;
  if (n[0] === 'C' && n.includes('b') && pc(m) >= 10) o++;
  if (n[0] === 'B' && n.includes('#') && pc(m) <= 1) o--;
  return n + o;
}
function mtof(m) { return S.a4 * Math.pow(2, (m - 69) / 12); }

let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------------- State & persistence ---------------- */
const STORE_KEY = 'sonic_alchemist_master_v1';
const STATE_VERSION = 2;
function str16(s) { const a = []; for (let i = 0; i < 16; i++) a.push(s[i] === 'x'); return a; }
const DRUM_PRESETS = {
  rock: { name: '4/4 Rock Drive', bpm: 120, subdiv: '16', swing: 0, cym: 'crash', p: {
    kick: 'x.......x.x.....', snare: '....x.......x...', ghost: '.......x......x.', hatC: 'x.x.x.x.x.x.x.x.', hatO: '................', cym: 'x...............' } },
  pop: { name: 'Pop Four-on-the-Floor', bpm: 118, subdiv: '16', swing: 0, cym: 'crash', p: {
    kick: 'x...x...x...x...', snare: '....x.......x...', ghost: '................', hatC: 'x...x...x...x...', hatO: '..x...x...x...x.', cym: 'x...............' } },
  half: { name: 'Half-Time Heavy Breakdown', bpm: 140, subdiv: '16', swing: 0, cym: 'crash', p: {
    kick: 'xx....x...x.x...', snare: '........x.......', ghost: '..............x.', hatC: '................', hatO: '................', cym: 'x...x...x...x...' } },
  shuffle: { name: '12/8 Blues Shuffle', bpm: 76, subdiv: 'trip', swing: 0, cym: 'ride', p: {
    kick: 'x.....x.........', snare: '...x.....x......', ghost: '.....x.....x....', hatC: '................', hatO: '................', cym: 'x.xx.xx.xx.x....' } },
  funk: { name: 'Syncopated Alt/Funk', bpm: 98, subdiv: '16', swing: 18, cym: 'crash', p: {
    kick: 'x..x...x..x.....', snare: '....x.......x...', ghost: '.x.....x.x....x.', hatC: 'xxxxxxx.xxxxxxx.', hatO: '.......x.......x', cym: '................' } }
};
const LANES = [
  { id: 'kick', name: 'Kick' }, { id: 'snare', name: 'Snare' }, { id: 'ghost', name: 'Ghost Snare' },
  { id: 'hatC', name: 'Closed Hi-Hat' }, { id: 'hatO', name: 'Open Hi-Hat' }, { id: 'cym', name: 'Crash / Ride' }
];
function patternFromPreset(key) { const p = DRUM_PRESETS[key].p, o = {}; for (const l of LANES) o[l.id] = str16(p[l.id]); return o; }

const SONG_PRESETS = {
  rock: [['Intro', 4], ['Verse 1', 8], ['Pre-Chorus', 4], ['Chorus 1', 8], ['Verse 2', 8], ['Pre-Chorus', 4], ['Chorus 2', 8], ['Solo / Break', 8], ['Bridge', 4], ['Final Chorus', 8], ['Outro', 4]],
  pop: [['Intro', 4], ['Verse 1', 8], ['Pre-Chorus', 4], ['Chorus 1', 8], ['Verse 2', 8], ['Pre-Chorus', 4], ['Chorus 2', 8], ['Bridge', 8], ['Final Chorus', 8], ['Outro', 2]],
  blues: [['Intro', 4], ['Verse 1', 12], ['Verse 2', 12], ['Solo / Break', 12], ['Verse 2', 12], ['Final Chorus', 12], ['Outro', 4]],
  metal: [['Intro', 8], ['Verse 1', 16], ['Pre-Chorus', 4], ['Chorus 1', 8], ['Verse 2', 16], ['Pre-Chorus', 4], ['Chorus 2', 8], ['Bridge', 8], ['Solo / Break', 16], ['Final Chorus', 8], ['Outro', 8]],
  alt: [['Intro', 8], ['Verse 1', 8], ['Chorus 1', 8], ['Verse 2', 8], ['Chorus 2', 8], ['Bridge', 8], ['Solo / Break', 4], ['Final Chorus', 16], ['Outro', 8]]
};
function songFromPreset(key) { return SONG_PRESETS[key].map(([name, bars]) => ({ name, bars, prog: '' })); }

function defaultState() {
  return {
    v: STATE_VERSION, chapter: 1,
    bpm: 100, swing: 0, subdiv: '16', muteMode: 'off', drumPreset: 'rock', cym: 'crash',
    pattern: patternFromPreset('rock'),
    root: 9, scale: 'aeolian',
    progression: [],
    voicing: 'root', timbre: 'piano', sustain: false, bassOn: true, chord4: 'd:0',
    tuning: 'g6E', extended: false, fretLabel: 'names', chord5: 'd:0',
    a4: 440, glideRange: 'mid',
    warmup: { elapsed: 0, done: false, doneAt: '' },
    lyrics: "Under the city lights I wander alone\nCounting the echoes of a voice I have known\nAnd I will rise above the fire tonight\nYou are the reason I believe in the light",
    songMap: songFromPreset('rock'), meter: '4/4', smPreset: 'rock',
    recipe: 'rock', coachStep: 0,
    authChecks: [false, false, false, false, false, false],
    checks: {}, fails: {},
    // v2
    screen: { name: 'today', arg: '' }, lastWhere: null,
    profile: null, sessMin: 20, plan: { date: '', done: {} },
    practice: { days: {}, skills: {}, muteBars: 0, tunerHits: 0, warmups: 0, best: 0, takes: 0, earAnswers: 0 },
    learnDone: [false, false, false, false, false, false, false, false], quiz: {},
    lang: '', theme: 'studio', guitarTone: 'steel', haptics: true, beatHaptic: false, lefty: false, kbOct: 1, fbPos: 0,
    // v2.1 Musician's Kit (metronome, recorder, ear trainer, songs)
    ...kitDefaults()
  };
}
let S = defaultState();
function mergeState(src) {
  const d = defaultState();
  if (!src || typeof src !== 'object') return d;
  for (const k in d) if (k in src && typeof src[k] === typeof d[k] && (Array.isArray(d[k]) === Array.isArray(src[k]))) d[k] = src[k];
  for (const l of LANES) if (!Array.isArray(d.pattern[l.id]) || d.pattern[l.id].length !== 16) d.pattern[l.id] = new Array(16).fill(false);
  d.bpm = clamp(Math.round(+d.bpm || 100), 40, 260);
  d.a4 = [432, 440, 442].includes(+d.a4) ? +d.a4 : 440;
  d.progression = d.progression.filter((c) => c && typeof c.root === 'number' && Array.isArray(c.tones)).slice(0, 8);
  d.songMap = d.songMap.filter((s) => s && typeof s.name === 'string').map((s) => ({ name: s.name, bars: clamp(Math.round(+s.bars || 4), 1, 64), prog: typeof s.prog === 'string' ? s.prog : '' }));
  if (!d.warmup || typeof d.warmup.elapsed !== 'number') d.warmup = { elapsed: 0, done: false, doneAt: '' };
  // v2 fields
  const dp = defaultState().practice;
  if (!d.practice || typeof d.practice !== 'object' || Array.isArray(d.practice)) d.practice = dp;
  for (const k in dp) if (typeof d.practice[k] !== typeof dp[k]) d.practice[k] = dp[k];
  if (!d.screen || typeof d.screen.name !== 'string') d.screen = { name: 'today', arg: '' };
  if (!d.plan || typeof d.plan.done !== 'object' || !d.plan.done) d.plan = { date: '', done: {} };
  if (d.learnDone.length !== 8) d.learnDone = defaultState().learnDone;
  if (d.profile && (typeof d.profile !== 'object' || !Array.isArray(d.profile.inst))) d.profile = null;
  if (![10, 20, 30].includes(d.sessMin)) d.sessMin = 20;
  if (!['studio', 'stage', 'day'].includes(d.theme)) d.theme = 'studio';
  if (!['steel', 'clean', 'synth'].includes(d.guitarTone)) d.guitarTone = 'steel';
  d.kbOct = clamp(Math.round(+d.kbOct || 0), 0, 2); d.fbPos = clamp(Math.round(+d.fbPos || 0), 0, 10);
  sanitizeState(d);
  d.v = STATE_VERSION;
  return d;
}
// Every value that picks from a table is checked, so an edited or foreign backup file cannot break a screen.
function sanitizeState(d) {
  const D = defaultState();
  const pick = (k, ok) => { if (!ok(d[k])) d[k] = D[k]; };
  const inObj = (o) => (v) => typeof o === 'undefined' || Object.prototype.hasOwnProperty.call(o, v);
  const g = (name) => (typeof window !== 'undefined' && name in window ? window[name] : undefined);
  d.root = Number.isInteger(d.root) && d.root >= 0 && d.root < 12 ? d.root : D.root;
  d.swing = clamp(Math.round(+d.swing || 0), 0, 100);
  d.chapter = clamp(Math.round(+d.chapter || 1), 1, 8);
  pick('scale', (v) => typeof SCALES === 'undefined' || !!SCALES[v]);
  pick('subdiv', (v) => ['8', '16', 'trip'].includes(v));
  pick('muteMode', (v) => ['off', '3-1', '2-2'].includes(v));
  pick('drumPreset', inObj(DRUM_PRESETS));
  pick('cym', (v) => ['crash', 'ride'].includes(v));
  pick('voicing', (v) => ['root', 'inv1', 'inv2', 'shell', 'spread', 'arp'].includes(v));
  pick('timbre', (v) => ['piano', 'epiano', 'pad', 'clav'].includes(v));
  pick('tuning', (v) => typeof allTunings === 'undefined' || !!allTunings()[v]);
  pick('fretLabel', (v) => ['names', 'degrees'].includes(v));
  pick('glideRange', (v) => ['low', 'mid', 'high'].includes(v));
  pick('meter', (v) => typeof PULSES === 'undefined' || !!PULSES[v]);
  pick('smPreset', inObj(SONG_PRESETS));
  pick('recipe', (v) => typeof RECIPES === 'undefined' || !!RECIPES[v]);
  pick('lang', (v) => ['', 'en', 'ro'].includes(v));
  d.coachStep = clamp(Math.round(+d.coachStep || 0), 0, 5);
  d.lyrics = String(d.lyrics).slice(0, 20000);
  if (!Array.isArray(d.authChecks) || d.authChecks.length !== 6) d.authChecks = D.authChecks.slice();
  d.authChecks = d.authChecks.map(Boolean);
  if (!d.checks || typeof d.checks !== 'object' || Array.isArray(d.checks)) d.checks = {};
  if (!d.fails || typeof d.fails !== 'object' || Array.isArray(d.fails)) d.fails = {};
  if (!d.quiz || typeof d.quiz !== 'object' || Array.isArray(d.quiz)) d.quiz = {};
  d.learnDone = d.learnDone.map(Boolean);
  for (const l of LANES) d.pattern[l.id] = d.pattern[l.id].map(Boolean);
  d.progression = d.progression.filter((c) => Number.isInteger(c.root) && c.root >= 0 && c.root < 12 && (typeof QUAL === 'undefined' || QUAL[c.q]) && c.tones.every((x) => Number.isInteger(x) && x >= 0 && x < 24))
    .map((c) => ({ root: c.root, q: c.q, tones: c.tones.slice(0, 4), sev: Number.isInteger(c.sev) ? c.sev : null, rn: String(c.rn || '').slice(0, 8), fn: String(c.fn || '').slice(0, 40), name: String(c.name || '').slice(0, 12) }));
  d.songMap = d.songMap.slice(0, 40).map((x) => ({ name: x.name.slice(0, 30), bars: x.bars, prog: x.prog.slice(0, 200) }));
  if (typeof sanitizeKit === 'function') sanitizeKit(d, D);
  void g;
}
/* ---- Storage: IndexedDB first (room for practice history), localStorage mirror on exit.
   v1 data (localStorage key above) is migrated on first v2 launch and left in place as a backup. ---- */
let idbP = null;
function idb() {
  if (idbP) return idbP;
  idbP = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no IndexedDB'));
    const r = indexedDB.open('sonic_alchemist', 2);
    // v2.1 adds 'takes' (Practice Recorder audio); 'kv' keeps the app state.
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); if (!db.objectStoreNames.contains('takes')) db.createObjectStore('takes'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return idbP;
}
function idbGet(key) { return idb().then((db) => new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); })); }
function idbSet(key, val) { return idb().then((db) => new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); })); }
let migratedFromV1 = false;
async function loadState() {
  let raw = null;
  try { const v = await Promise.race([idbGet('state'), new Promise((r) => setTimeout(() => r(null), 1500))]); if (v) raw = JSON.parse(v); } catch (e) { raw = null; }
  if (!raw) {
    try { const ls = localStorage.getItem(STORE_KEY); if (ls) { raw = JSON.parse(ls); migratedFromV1 = !raw.v || raw.v < 2; } } catch (e) { raw = null; }
  }
  S = raw ? mergeState(raw) : defaultState();
}
function setSaveBadge(k, cls) { const b = $('saveBadge'); if (b) { b.textContent = t(k); b.className = 'badge ' + cls; } }
let saveTimer = 0;
function save() {
  setSaveBadge('saving', 'gold');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const json = JSON.stringify(S);
    idbSet('state', json).then(() => setSaveBadge('saved', 'ok')).catch(() => {
      try { localStorage.setItem(STORE_KEY, json); setSaveBadge('saved', 'ok'); } catch (e) { setSaveBadge('notSaved', 'bad'); }
    });
  }, 300);
}
function saveNow() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { ignoreErr(e); } idbSet('state', JSON.stringify(S)).catch(() => {}); }

/* ---------------- Shared Web Audio engine ---------------- */
let ctx = null, master = null, comp = null, noiseBuf = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { toast('This browser has no Web Audio support.'); return null; }
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx.onstatechange = updateAudioBadge;
  }
  if (ctx.state === 'suspended') ctx.resume().then(updateAudioBadge).catch(() => {});
  return ctx;
}
function updateAudioBadge() {
  const b = $('audioBadge');
  if (ctx && ctx.state === 'running') { b.textContent = t('audioReady'); b.className = 'badge ok'; b.hidden = true; const sb = $('soundBadge'); if (sb) { sb.hidden = false; updateSoundBadge(); } }
  else { b.textContent = t('audioTap'); b.className = 'badge bad'; b.hidden = false; }
}
function unlockOnce() { if (audio()) preloadSounds(); updateAudioBadge(); }
document.addEventListener('pointerdown', unlockOnce, { capture: true });
document.addEventListener('keydown', unlockOnce, { capture: true });

function noiseSrc(t) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random(); s.loopEnd = 1.99; return s; }
function envGain(t, peak, attack, decay, dest) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest || master);
  return g;
}

/* ---- drum kit voices ---- */
let openHatGain = null;
const Drums = {
  kick(t, v) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    const g = envGain(t, 1.0 * v, 0.003, 0.42);
    o.connect(g); o.start(t); o.stop(t + 0.5);
    const n = noiseSrc(t), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    const g2 = envGain(t, 0.25 * v, 0.001, 0.015); n.connect(hp); hp.connect(g2); n.start(t); n.stop(t + 0.05);
  },
  snare(t, v) {
    const n = noiseSrc(t), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.6;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const g = envGain(t, 0.7 * v, 0.002, 0.2); n.connect(bp); bp.connect(hp); hp.connect(g); n.start(t); n.stop(t + 0.3);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    const g2 = envGain(t, 0.5 * v, 0.002, 0.11); o.connect(g2); o.start(t); o.stop(t + 0.2);
  },
  ghost(t, v) { Drums.snare(t, 0.22 * v); },
  hatC(t, v) {
    if (openHatGain) { try { openHatGain.gain.cancelScheduledValues(t); openHatGain.gain.setTargetAtTime(0.0001, t, 0.012); } catch (e) { ignoreErr(e); } openHatGain = null; }
    const n = noiseSrc(t), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 10500; bp.Q.value = 0.8;
    const g = envGain(t, 0.32 * v, 0.001, 0.05); n.connect(hp); hp.connect(bp); bp.connect(g); n.start(t); n.stop(t + 0.1);
  },
  hatO(t, v) {
    const n = noiseSrc(t), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 9500; bp.Q.value = 0.7;
    const g = envGain(t, 0.3 * v, 0.002, 0.42); n.connect(hp); hp.connect(bp); bp.connect(g); n.start(t); n.stop(t + 0.5);
    openHatGain = g;
  },
  cym(t, v) {
    if (S.cym === 'ride') {
      const g = envGain(t, 0.16 * v, 0.002, 0.9); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 1.2; bp.connect(g);
      [1, 1.483, 1.932, 2.546].forEach((r) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 420 * r; o.connect(bp); o.start(t); o.stop(t + 1); });
      const n = noiseSrc(t), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 8000;
      const g2 = envGain(t, 0.1 * v, 0.002, 0.6); n.connect(hp); hp.connect(g2); n.start(t); n.stop(t + 0.7);
    } else {
      const n = noiseSrc(t), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200;
      const g = envGain(t, 0.38 * v, 0.003, 1.6); n.connect(hp); hp.connect(g); n.start(t); n.stop(t + 1.7);
      const bp = ctx.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 3000;
      const g2 = envGain(t, 0.06 * v, 0.002, 1.1); bp.connect(g2);
      [1, 1.342, 1.789, 2.23, 2.71].forEach((r) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 520 * r; o.connect(bp); o.start(t); o.stop(t + 1.2); });
    }
  }
};
function hitDrum(id, t, v) { if (!audio()) return; Drums[id](t === undefined ? ctx.currentTime + 0.01 : t, v === undefined ? 1 : v); }

/* ---- keys / piano voices (three timbres) ---- */
const activeVoices = [];
// Per-bank gain, measured so chords and plucks sit within a few dB of each other (scripts/music-audit.cjs).
const BANK_GAIN = { piano: 1.7, epiano: 0.8, steel: 1.7, clean: 1.5, bass: 1.7 };
function startVoice(midi, t, vel, timbre) {
  if (!audio()) return null;
  timbre = timbre || S.timbre; vel = vel === undefined ? 0.5 : vel;
  const bank = bankForTimbre(timbre);
  if (bank && sampleReady(bank)) return sampleVoice(bank, midi, t, vel, bank === 'pad' ? { attack: 0.22, release: 0.9, gain: 0.75 } : { gain: BANK_GAIN[bank] || 1, release: 0.3 });
  const f = mtof(midi);
  const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.connect(master);
  const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.connect(out);
  const oscs = [];
  const add = (type, freq, gain, detune) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; if (detune) o.detune.value = detune; const g = ctx.createGain(); g.gain.value = gain; o.connect(g); g.connect(filt); o.start(t); oscs.push(o); return o; };
  let rel = 0.35;
  const peak = vel * 0.32;
  if (timbre === 'pad') {
    add('sawtooth', f, 0.35, -7); add('sawtooth', f, 0.35, 7); add('triangle', f / 2, 0.25);
    filt.frequency.setValueAtTime(700, t); filt.frequency.linearRampToValueAtTime(1800, t + 0.8); filt.Q.value = 0.4;
    out.gain.exponentialRampToValueAtTime(peak * 0.75, t + 0.35);
    rel = 0.9;
  } else if (timbre === 'clav') {
    add('square', f, 0.4); add('sawtooth', f * 2, 0.15);
    filt.type = 'bandpass'; filt.frequency.setValueAtTime(Math.min(f * 6, 9000), t); filt.frequency.exponentialRampToValueAtTime(Math.max(f * 2, 300), t + 0.25); filt.Q.value = 2.5;
    out.gain.exponentialRampToValueAtTime(peak * 0.9, t + 0.003);
    out.gain.setTargetAtTime(peak * 0.05, t + 0.003, 0.18);
    rel = 0.08;
  } else {
    const car = add('sine', f, 0.6); add('triangle', f, 0.35); add('sine', f * 2, 0.12); add('sine', f * 3.01, 0.04);
    const mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = f * 7; mg.gain.setValueAtTime(f * 0.9, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.35);
    mod.connect(mg); mg.connect(car.frequency); mod.start(t); oscs.push(mod);
    filt.frequency.setValueAtTime(Math.min(5200, f * 14), t); filt.frequency.exponentialRampToValueAtTime(Math.min(2400, f * 5 + 400), t + 0.9); filt.Q.value = 0.3;
    out.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    out.gain.setTargetAtTime(peak * 0.28, t + 0.006, 0.55 + (84 - clamp(midi, 24, 96)) * 0.012);
    rel = 0.3;
  }
  const v = {
    midi, ended: false,
    release(at) {
      if (v.ended) return; v.ended = true;
      at = Math.max(at === undefined ? ctx.currentTime : at, ctx.currentTime);
      const gp = out.gain;
      if (gp.cancelAndHoldAtTime) gp.cancelAndHoldAtTime(at); else { gp.cancelScheduledValues(at); gp.setValueAtTime(gp.value, at); }
      gp.setTargetAtTime(0.0001, at, rel / 4);
      oscs.forEach((o) => { try { o.stop(at + rel + 0.2); } catch (e) { ignoreErr(e); } });
      setTimeout(() => { const i = activeVoices.indexOf(v); if (i >= 0) activeVoices.splice(i, 1); try { out.disconnect(); } catch (e) { ignoreErr(e); } }, (at - ctx.currentTime + rel + 0.4) * 1000);
    }
  };
  activeVoices.push(v);
  if (activeVoices.length > 48) activeVoices[0].release();
  return v;
}
function playNote(midi, t, dur, vel, timbre) {
  if (!audio()) return;
  t = t === undefined ? ctx.currentTime + 0.01 : t;
  const v = startVoice(midi, t, vel, timbre); if (v) v.release(t + (dur || 0.8));
}
function playNotes(midis, t, dur, vel, timbre) { midis.forEach((m) => playNote(m, t, dur, vel, timbre)); }
function stopAllVoices() { activeVoices.slice().forEach((v) => v.release()); }

/* ---- plucked strings (Karplus-Strong, pitch-exact via playbackRate) ---- */
const pluckCache = new Map();
function pluckBuffer(midi, kind) {
  const key = kind + ':' + midi + ':' + S.a4;
  if (pluckCache.has(key)) return pluckCache.get(key);
  const sr = ctx.sampleRate, f = mtof(midi), N = Math.max(2, Math.floor(sr / f - 0.5));
  const dur = kind === 'bass' ? 2.6 : 2.2, len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, len, sr), y = buf.getChannelData(0);
  const decay = kind === 'bass' ? 0.9975 : clamp(0.9992 - (f / 20000), 0.990, 0.9992);
  let prev = 0;
  for (let i = 0; i < N; i++) {
    let r = Math.random() * 2 - 1;
    if (kind === 'bass') { prev = prev * 0.75 + r * 0.25; r = prev * 2.2; }
    else { prev = prev * 0.35 + r * 0.65; r = prev; }
    y[i] = r;
  }
  for (let i = N; i < len; i++) y[i] = decay * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
  let mx = 0; for (let i = 0; i < len; i++) mx = Math.max(mx, Math.abs(y[i]));
  if (mx > 0) for (let i = 0; i < len; i++) y[i] /= mx;
  const res = { buf, rate: f * (N + 0.5) / sr };
  pluckCache.set(key, res);
  if (pluckCache.size > 300) pluckCache.delete(pluckCache.keys().next().value);
  return res;
}
function pluck(midi, t, kind, vel, dur) {
  if (!audio()) return;
  t = t === undefined ? ctx.currentTime + 0.01 : t;
  kind = kind || (midi < 40 ? 'bass' : 'guitar');
  const bank = bankForPluck(kind);
  if (bank && sampleReady(bank)) {
    const v = sampleVoice(bank, midi, t, vel, { gain: BANK_GAIN[bank] || 1, release: 0.12, lowpass: kind === 'bass' ? 2600 : 0 });
    if (v) v.release(t + (dur || 2));
    return;
  }
  const { buf, rate } = pluckBuffer(midi, kind);
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  const g = ctx.createGain(); const peak = (vel === undefined ? 0.6 : vel) * (kind === 'bass' ? 0.75 : 0.5);
  const len = Math.min(dur || 2, buf.duration / rate - 0.05);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.setValueAtTime(peak, t + Math.max(0.01, len - 0.12)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'bass' ? 1600 : 6500;
  s.connect(lp); lp.connect(g); g.connect(master); s.start(t); s.stop(t + len + 0.02);
}

/* ---- pure reference tone (for tuning) ---- */
function refTone(midi, dur) {
  if (!audio()) return;
  const t = ctx.currentTime + 0.02, f = mtof(midi);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.15; o2.connect(g2);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.04);
  g.gain.setValueAtTime(0.28, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g2.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}

/* ---- vocal glide tone (formant-filtered sawtooth with vibrato) ---- */
function vocalGlide(fromMidi, toMidi, dur) {
  if (!audio()) return;
  const t = ctx.currentTime + 0.03, f1 = mtof(fromMidi), f2 = mtof(toMidi);
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.45);
  o.frequency.setValueAtTime(f2, t + dur * 0.55);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f1 * 0.012, t + 0.8);
  lfo.connect(lg); lg.connect(o.frequency);
  const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.5, t + 0.18);
  out.gain.setValueAtTime(0.5, t + dur - 0.35); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(master);
  [[800, 1, 8], [1150, 0.5, 10], [2900, 0.18, 12]].forEach(([fq, gain, q]) => {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain * 2.2; o.connect(bp); bp.connect(g); g.connect(out);
  });
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}
