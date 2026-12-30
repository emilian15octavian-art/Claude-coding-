// QA bot army: 26 small checkers that look over a finished edit like a team of assistant editors.
// Each bot finds problems in one area (colour, text, edit, audio, brand, viral) and, where a safe
// correction exists, carries a fix() that changes the project. autoFix() runs every fix, then
// checks again (fixes can uncover new issues), up to 3 passes. Pure logic: no DOM, so Node tests
// run it too. Spelling uses nspell (MIT) with the en_US Hunspell dictionary (dictionary-en,
// MIT AND BSD), loaded only when the Typo bot is needed.
import { layout, clipDur, frameAt, relockLip } from './timeline.js';
import { subjectAt, project } from './framing.js';
import { styleOf } from './overlay.js';
import { logoSpot } from './autoedit.js';
import { retentionReport, fillGaps, loopSeam } from './retention.js';
import { grammarReport } from './grammar.js';

const uid = (p) => `${p}${Math.random().toString(36).slice(2, 9)}`;
import { getBrand, logoSrc } from './brand.js';
export const SITE = 'bleedingdebts316.com';
const BRAND_WORDS = ['bleeding', 'debts', 'bd316', 'bleedingdebts316', 'dip', 'd.i.p', 'rush', 'flow', 'cornucopium', 'insurrexion', 'romanian', 'metalcore', 'deathcore', 'djent', 'riff', 'riffs', 'breakdown', 'pov', 'tiktok', 'youtube', 'reels', 'shorts', 'instagram', 'spotify', 'psalm', 'yeah', 'ok', 'okay', 'hmm', 'gonna', 'wanna', 'gotta', 'ya', 'yo',
  'headbang', 'headbanging', 'mosh', 'moshpit', 'shred', 'shredding', 'growl', 'growls', 'singalong', 'setlist', 'merch', 'livestream', 'playlist', 'vlog', 'broll', 'reel', 'collab', 'drummer', 'bassist', 'frontman', 'gig', 'gigs', 'amp', 'amps', 'distorted', 'hashtag', 'unplugged', 'acoustic', 'downtuned', 'chugs', 'shout', 'outro', 'intro', 'prechorus', 'worship', 'hallelujah', 'amen'];
const CONTRACTIONS = { dont: "don't", cant: "can't", wont: "won't", im: "I'm", ive: "I've", didnt: "didn't", doesnt: "doesn't", isnt: "isn't", youre: "you're", thats: "that's", whats: "what's", couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't", wasnt: "wasn't", arent: "aren't", theyre: "they're", hes: "he's", shes: "she's", lets: null };
const LYRIC = { test: (t) => !!t?.lyric || /lyric/.test(t?.style || '') }; const NOFIX = /bd-title|marquee/; // lyric lines are the artist's words: never auto-corrected
const med = (xs) => { const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q); return a.length ? a[a.length >> 1] : NaN; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const words = (s) => String(s || '').match(/[\p{L}'’]+/gu) || [];

// ---------- spelling (lazy) ----------
let spellerP = null;
/** Load nspell with the bundled en_US dictionary. Pass {aff, dic} to skip fetching (tests, Node). */
export function loadSpeller({ aff, dic, base = 'build/dict/' } = {}) {
  if (!spellerP) spellerP = (async () => {
    const { default: nspell } = await import('nspell');
    if (!aff) { const [a, d] = await Promise.all([fetch(`${base}en.aff`), fetch(`${base}en.dic`)]); if (!a.ok || !d.ok) throw new Error('dictionary missing'); aff = await a.text(); dic = await d.text(); }
    const sp = nspell(aff, dic); BRAND_WORDS.forEach((w) => sp.add(w)); for (const w of `${getBrand().name} ${getBrand().site}`.split(/[^\p{L}0-9.']+/u)) if (w) { sp.add(w); sp.add(w.toLowerCase()); } return sp;
  })().catch((e) => { spellerP = null; throw e; });
  return spellerP;
}
/** True when most words are English: Romanian lyrics are not spell-checked against English. */
export function looksEnglish(text, sp) { const w = words(text).filter((x) => x.length > 2); if (!w.length) return false; return w.filter((x) => sp.correct(x) || sp.correct(x.toLowerCase())).length / w.length >= 0.6; }
// optimal string alignment distance: a swap of two letters ("recieve") counts as one edit
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
/** Typos in a string: [{ word, suggestion|null }]. A suggestion is given only when it is one edit away. */
export function typos(text, sp) {
  const out = [];
  for (const w of words(text)) {
    if (w.length < 3 || /^[A-Z0-9]+$/.test(w) && w.length <= 4) continue;
    if (sp.correct(w) || sp.correct(w.toLowerCase()) || sp.correct(w.replace(/[’']s$/, ''))) continue;
    if (CONTRACTIONS[w.toLowerCase()] !== undefined) continue; // the grammar bot owns these
    const sug = sp.suggest(w).find((s) => lev(s.toLowerCase(), w.toLowerCase()) <= 1) || null;
    out.push({ word: w, suggestion: sug && (w[0] === w[0].toUpperCase() ? sug[0].toUpperCase() + sug.slice(1) : sug) });
  }
  return out;
}

// ---------- grammar / punctuation rules (no dictionary needed) ----------
/** Clean a line: spacing, punctuation, repeated words, lone "i", common contractions. */
export function polish(s) {
  let t = String(s);
  const urls = []; t = t.replace(/\b[\w.-]+\.(com|ro|net|org|io|dev)\b(?:\/[^\s,!?]*)?/gi, (m) => { urls.push(m); return `\u0000${urls.length - 1}\u0000`; });
  t = t.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.!?;:])/g, '$1').replace(/([,!?;:])(?=[\p{L}])/gu, '$1 ').replace(/\.(?=[\p{Lu}])/gu, '. ');
  t = t.replace(/\b(\p{L}+)(\s+\1\b)+/giu, '$1');
  t = t.replace(/(^|[\s"“(])i(?=[\s'’,.!?]|$)/g, '$1I').replace(/(^|\s)i'(m|ve|ll|d)\b/g, "$1I'$2");
  t = t.replace(/\b(\p{L}+)\b/gu, (w) => { const c = CONTRACTIONS[w.toLowerCase()]; if (!c) return w; return w[0] === w[0].toUpperCase() ? c[0].toUpperCase() + c.slice(1) : c; });
  t = t.replace(/!{3,}/g, '!!').replace(/\?{3,}/g, '??').replace(/\.{4,}/g, '...');
  for (const [o, c] of [['(', ')'], ['“', '”']]) { const n = t.split(o).length - t.split(c).length; if (n > 0) t += c.repeat(n); }
  if ((t.match(/"/g) || []).length % 2) t = t.replace(/"(?![^"]*")/, '');
  t = t.split('\n').map((l) => l.trim()).join('\n').trim();
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => urls[+i]);
}
/** Brand spelling outside the deliberate lowercase title card. */
export function brandFix(s) {
  return String(s)
    .replace(/\bbleeding\s*debts\s*(316)?\b(?!\.com|316\.com)/gi, (m, n) => (m === m.toUpperCase() ? m : /bleedingdebts316/i.test(m.replace(/\s/g, '')) && !/\s/.test(m) ? m : `Bleeding Debts${n ? ' 316' : ''}`))
    .replace(/\bbleeding\s*debts\s*316\s*\.\s*com\b/gi, SITE).replace(/\bbleedingdebts\.com\b/gi, SITE).replace(/\bwww\.bleedingdebts316\.com\b/gi, SITE)
    .replace(/\bbd\s?316\b/gi, 'BD316');
}

// ---------- helpers on the project ----------
const visClips = (P) => P.video.filter((c) => c.kind === 'video' || c.kind === 'image');
function clipStat(P, c, key) {
  const m = P.media[c.media]; const s = (m?.samples || []).filter((x) => Number.isFinite(x[key]) && (m.kind === 'image' || (x.t >= c.in - 0.5 && x.t <= c.out + 0.5)));
  return s.length ? s.reduce((a, x) => a + x[key], 0) / s.length : NaN;
}
const isShort = (P) => P.aspect === '9:16' || P.aspect === '4:5' || P.aspect === '1:1';
const music = (P) => P.audio.find((a) => a.kind === 'music');
const textsAt = (P, t) => P.text.filter((x) => x.start <= t && x.end > t);
const SAFE = (P) => (P.aspect === '9:16' ? { x0: 0.06, x1: 0.86, y0: 0.08, y1: 0.8 } : { x0: 0.04, x1: 0.96, y0: 0.05, y1: 0.95 });

/** Every bot: { id, icon, name, area, check(P, ctx) => [{ msg, fix?, sev: 'fix'|'warn'|'tip', act? }] } */
export const ARMY = [
  // ----- colour -----
  { id: 'exposure', icon: '☀️', name: 'Exposure', area: 'colour', check(P) {
    // compares what each clip looks like after its current exposure setting; each clip is corrected once
    const cs = visClips(P); const b = cs.map((c) => clipStat(P, c, 'bright') * 2 ** (c.adj?.exposure || 0)); const m = med(b); if (!Number.isFinite(m)) return [];
    return cs.flatMap((c, i) => {
      if (!Number.isFinite(b[i]) || c.adj?.exposure || c.adj?._auto) return [];
      const want = Math.max(m, 0.1), r = want / Math.max(b[i], 0.01);
      if (r > 0.72 && r < 1.38) return [];
      const ev = +clamp(Math.log2(r) * 0.7, -0.8, 0.8).toFixed(2);
      return [{ sev: 'fix', msg: `Clip ${P.video.indexOf(c) + 1} ${r > 1 ? (b[i] < m * 0.72 ? 'is darker than the rest' : 'is too dark to see on a phone screen') : 'is brighter than the rest'}: exposure ${ev > 0 ? '+' : ''}${ev} EV`, fix: () => { c.adj = { ...(c.adj || {}), exposure: ev, _auto: 1 }; } }];
    });
  } },
  { id: 'balance', icon: '⚖️', name: 'White balance', area: 'colour', check(P) {
    const cs = visClips(P); const w = cs.map((c) => clipStat(P, c, 'warm') + (c.adj?.temp || 0) * 0.16), g = cs.map((c) => clipStat(P, c, 'green') + (c.adj?.tint || 0) * 0.06); const mw = med(w), mg = med(g); if (!Number.isFinite(mw)) return [];
    return cs.flatMap((c, i) => {
      if (c.adj?.temp || c.adj?.tint || c.adj?._autoWb) return [];
      const dw = w[i] - mw, dg = (g[i] || 0) - (mg || 0); const fixT = Math.abs(dw) > 0.06, fixG = Math.abs(dg) > 0.045;
      if (!fixT && !fixG) return [];
      const temp = fixT ? +clamp(-dw / 0.16, -0.6, 0.6).toFixed(2) : 0, tint = fixG ? +clamp(-dg / 0.06, -0.5, 0.5).toFixed(2) : 0;
      return [{ sev: 'fix', msg: `Clip ${P.video.indexOf(c) + 1} has a ${fixT ? (dw > 0 ? 'warm/orange' : 'cold/blue') : dg > 0 ? 'green' : 'magenta'} cast: matched to the other shots`, fix: () => { c.adj = { ...(c.adj || {}), temp, tint, _autoWb: 1 }; } }];
    });
  } },
  { id: 'looks', icon: '🎨', name: 'Look match', area: 'colour', check(P) {
    // a Look Arc (one look per song section) and looks you picked by hand are planned, not mistakes
    const stray = P.video.filter((c) => c.filter && !c.filter.arc && !c.filter.locked);
    const own = new Set(stray.map((c) => c.filter.id).filter((x) => x && x !== 'inherit' && x !== 'none'));
    return own.size > 2 ? [{ sev: 'fix', msg: `${own.size} different looks on single clips: one look for the whole video reads as one film`, fix: () => { for (const c of stray) c.filter.id = 'inherit'; } }] : [];
  } },
  { id: 'overcooked', icon: '🔥', name: 'Over-grade', area: 'colour', check(P) {
    return [P, ...P.video].flatMap((o) => { const a = o.adj || {}; const bad = ['satur', 'contrast', 'exposure'].filter((k) => Math.abs(a[k] || 0) > 0.85); return bad.length ? [{ sev: 'fix', msg: `${o === P ? 'Whole video' : `Clip ${P.video.indexOf(o) + 1}`}: ${bad.join(', ')} pushed to the limit (banding, clipped skin)`, fix: () => { for (const k of bad) a[k] = Math.sign(a[k]) * 0.6; } }] : []; });
  } },
  { id: 'black', icon: '⬛', name: 'Black start', area: 'colour', check(P) {
    const c = P.video[0]; const m = c && P.media[c.media]; if (!m || m.kind !== 'video' || !m.samples?.length) return [];
    const first = m.samples.find((x) => x.t >= c.in - 0.01); if (!first || first.bright > 0.04) return [];
    const ok = m.samples.find((x) => x.t > c.in && x.t < c.out - 0.5 && x.bright > 0.08);
    return [{ sev: ok ? 'fix' : 'warn', msg: 'The video opens on a black frame: viewers scroll past', fix: ok ? () => { const d = c.out - c.in; c.in = ok.t; c.out = Math.min(m.duration, ok.t + d); } : undefined }];
  } },
  // ----- text -----
  { id: 'typo', icon: '🔤', name: 'Typo', area: 'text', needsSpeller: true, check(P, { speller }) {
    if (!speller) return [];
    return P.text.flatMap((t) => {
      if (!looksEnglish(t.text, speller)) return [];
      const own = new Set(`${getBrand().name} ${getBrand().site}`.toLowerCase().split(/[^\p{L}0-9']+/u));
      return typos(t.text, speller).filter(({ word }) => !own.has(word.toLowerCase())).map(({ word, suggestion }) => (suggestion && !LYRIC.test(t) && !t.userEdited
        ? { sev: 'fix', msg: `"${word}" → "${suggestion}"`, fix: () => { t.text = t.text.replace(new RegExp(`\\b${word}\\b`), suggestion); } }
        : { sev: 'warn', msg: `Check the spelling of "${word}"${suggestion ? ` (maybe "${suggestion}")` : ''}${LYRIC.test(t) ? ' (lyric line: not changed)' : t.userEdited ? ' (your text: not changed)' : ''}` }));
    });
  } },
  { id: 'grammar', icon: '📝', name: 'Grammar & punctuation', area: 'text', check(P) {
    return P.text.filter((t) => !NOFIX.test(t.style)).flatMap((t) => { const p = polish(t.text); return p !== t.text ? [{ sev: 'fix', msg: `"${t.text.slice(0, 40)}" → "${p.slice(0, 40)}"`, fix: () => { t.text = p; } }] : []; });
  } },
  { id: 'brand', icon: '🩸', name: 'Brand spelling', area: 'text', check(P) {
    if (getBrand().mode !== 'bd316') return [];
    const out = P.text.filter((t) => !NOFIX.test(t.style)).flatMap((t) => { const p = brandFix(t.text); return p !== t.text ? [{ sev: 'fix', msg: `Brand name: "${p.slice(0, 40)}"`, fix: () => { t.text = p; } }] : []; });
    if (P.caption) { const p = brandFix(P.caption); if (p !== P.caption) out.push({ sev: 'fix', msg: 'Brand name spelling in the caption', fix: () => { P.caption = p; } }); }
    return out;
  } },
  { id: 'capital', icon: '🔠', name: 'Capitals', area: 'text', check(P) {
    return P.text.filter((t) => /hook|title|caption|subtitle|bd-hook/.test(t.style) && !NOFIX.test(t.style) && !t.keepCase && !styleOf(t).upper && /^[a-z]/.test(t.text)).map((t) => ({ sev: 'fix', msg: `Capital letter at the start of "${t.text.slice(0, 30)}"`, fix: () => { t.text = t.text[0].toUpperCase() + t.text.slice(1); } }));
  } },
  { id: 'empty', icon: '🫥', name: 'Empty text', area: 'text', check(P) {
    return P.text.filter((t) => !String(t.text || '').trim()).map((t) => ({ sev: 'fix', msg: 'Empty text box removed', fix: () => { P.text = P.text.filter((x) => x !== t); } }));
  } },
  { id: 'reading', icon: '👀', name: 'Reading time', area: 'text', check(P) {
    const D = layout(P).duration;
    return P.text.filter((t) => !LYRIC.test(t) && !/marquee/.test(t.style)).flatMap((t) => {
      const n = words(t.text).length, dur = t.end - t.start, need = clamp(n / 3.2 + 0.4, 0.8, 6);
      if (dur >= need - 0.05) return [];
      const end = +Math.min(D, t.start + need).toFixed(3);
      return [{ sev: end - t.start >= need - 0.05 ? 'fix' : 'warn', msg: `"${t.text.slice(0, 30)}" is on screen ${dur.toFixed(1)} s: ${n} words need ${need.toFixed(1)} s`, fix: end > t.end ? () => { t.end = end; } : undefined }];
    });
  } },
  { id: 'timing', icon: '⏱', name: 'Out of time', area: 'text', check(P) {
    const D = layout(P).duration;
    return [...P.text, ...P.stickers].flatMap((t) => (t.start >= D - 0.05 ? [{ sev: 'fix', msg: `"${t.text || t.kind}" starts after the video ends: removed`, fix: () => { P.text = P.text.filter((x) => x !== t); P.stickers = P.stickers.filter((x) => x !== t); } }]
      : t.end > D + 0.01 ? [{ sev: 'fix', msg: `"${(t.text || t.kind).slice(0, 30)}" runs past the end: trimmed`, fix: () => { t.end = +D.toFixed(3); } }] : []));
  } },
  { id: 'safe', icon: '📐', name: 'Safe zone', area: 'text', check(P) {
    const z = SAFE(P);
    return P.text.filter((t) => !/marquee/.test(t.style)).flatMap((t) => {
      const x = clamp(t.x, z.x0 + 0.02, z.x1 - 0.02), y = clamp(t.y, z.y0, z.y1);
      if (Math.abs(x - t.x) < 0.005 && Math.abs(y - t.y) < 0.005) return [];
      return [{ sev: 'fix', msg: `"${t.text.slice(0, 30)}" sits under the ${P.aspect === '9:16' ? 'TikTok/Reels buttons' : 'frame edge'}: moved inside`, fix: () => { t.x = +x.toFixed(3); t.y = +y.toFixed(3); } }];
    });
  } },
  { id: 'overlap', icon: '🧱', name: 'Text overlap', area: 'text', check(P) {
    const out = []; const seen = new Set();
    for (const a of P.text) for (const b of P.text) {
      if (a === b || seen.has(b.id + a.id) || /marquee/.test(a.style + b.style)) continue;
      if (a.start < b.end && b.start < a.end && Math.abs(a.y - b.y) < 0.075 && Math.abs(a.x - b.x) < 0.35) {
        seen.add(a.id + b.id); const z = SAFE(P); const late = a.start > b.start ? a : b, other = late === a ? b : a;
        const y = +clamp(other.y + (other.y > 0.5 ? -0.12 : 0.12), z.y0, z.y1).toFixed(3);
        out.push({ sev: 'fix', msg: `"${late.text.slice(0, 24)}" covers "${other.text.slice(0, 24)}": moved apart`, fix: () => { late.y = y; } });
      }
    }
    return out;
  } },
  { id: 'contrast', icon: '◐', name: 'Legibility', area: 'text', check(P) {
    return P.text.flatMap((t) => {
      const s = styleOf(t); if ((s.box && s.box !== 'none') || s.stroke || s.shadow) return [];
      const c = String(s.color || '#fff'); const hex = c.startsWith('#') && c.length >= 7 ? c : '#ffffff';
      const lum = (parseInt(hex.slice(1, 3), 16) * 0.3 + parseInt(hex.slice(3, 5), 16) * 0.59 + parseInt(hex.slice(5, 7), 16) * 0.11) / 255;
      return [{ sev: 'fix', msg: `"${t.text.slice(0, 30)}" has no outline or shadow: ${lum > 0.5 ? 'unreadable on bright shots' : 'unreadable on dark shots'}`, fix: () => { t.custom = { ...(t.custom || {}), shadow: true, ...(lum <= 0.5 ? { stroke: '#ffffff', strokeW: 0.08 } : {}) }; } }];
    });
  } },
  { id: 'logo-clash', icon: '🧲', name: 'Logo clash', area: 'brand', check(P) {
    const out = [];
    for (const s of P.stickers.filter((x) => x.kind === 'logo' && !x.pinned)) {
      const hit = P.text.find((t) => t.start < s.end && s.start < t.end && Math.abs(t.y - s.y) < 0.07 && Math.abs(t.x - s.x) < 0.3 + (t.text || '').length * 0.008);
      if (hit) { const ny = s.y > 0.5 ? 0.1 : 0.9; out.push({ sev: 'fix', msg: `The logo sits on "${hit.text.slice(0, 24)}": moved to the ${ny < 0.5 ? 'top' : 'bottom'} corner`, fix: () => { s.y = ny; } }); }
    }
    return out;
  } },
  { id: 'face-clear', icon: '🙂', name: 'Face clear', area: 'brand', check(P) {
    // a caption or hook printed across the singer's face is the first thing viewers notice: move it to the free part of the frame
    const [aw, ah] = (P.aspect || '9:16').split(':').map(Number); const L = layout(P); const out = [];
    for (const t of P.text) {
      if (t.pinned || t.anim?.loop === 'marquee' || !(t.end > t.start)) continue;
      const fs = (styleOf(t).size || 0.05) * (t.size || 1) * (t.scale || 1); const chars = String(t.text || '').length;
      const full = chars * fs * 0.55 * (ah / aw); const maxW = t.maxW || 0.86; const w = Math.min(full, maxW), h = Math.ceil(full / maxW || 1) * fs * 1.25;
      const faces = []; for (let T = Math.max(0, t.start); T < Math.min(t.end, L.duration); T += 0.25) {
        const ly = frameAt(P, T, L).layers.at(-1); const m = ly && P.media[ly.media]; if (!m?.w || !m.h) continue;
        const b = subjectAt(m.track, m.kind === 'image' ? 0 : ly.srcT); faces.push(b?.face ? project(b.face, ly.params, m.w / m.h, aw / ah) : null);
      }
      if (!faces.length) continue;
      const hitShare = (y) => faces.filter((f) => f && Math.max(0, Math.min(t.x + w / 2, f.x + f.w / 2) - Math.max(t.x - w / 2, f.x - f.w / 2)) * Math.max(0, Math.min(y + h / 2, f.y + f.h / 2) - Math.max(y - h / 2, f.y - f.h / 2)) > 0.2 * w * h).length / faces.length;
      if (hitShare(t.y) < 0.3) continue;
      const ny = [0.74, 0.2, 0.84, 0.12].filter((y) => Math.abs(y - t.y) > 0.05).find((y) => hitShare(y) < 0.1);
      if (ny !== undefined) out.push({ sev: 'fix', msg: `"${String(t.text).slice(0, 24)}" covers the face: moved ${ny > t.y ? 'down' : 'up'}`, fix: () => { t.y = ny; } });
      else out.push({ sev: 'warn', msg: `"${String(t.text).slice(0, 24)}" covers the face and the face moves around the whole frame: place it by hand` });
    }
    return out;
  } },
  { id: 'framing', icon: '🎯', name: 'Framing', area: 'edit', check(P) {
    const used = new Set(P.video.map((c) => c.media)); const ms = [...used].map((id) => P.media[id]).filter((m) => m && (m.kind === 'video' || m.kind === 'image'));
    const out = []; const unscanned = ms.filter((m) => !m.track);
    if (unscanned.length) out.push({ sev: 'warn', msg: `${unscanned.length} clip(s) not scanned for faces yet: they can't be kept in frame`, act: 'reframe' });
    if (P.keepInFrame === false && ms.some((m) => m.track?.length) && P.aspect !== '16:9') out.push({ sev: 'tip', msg: 'Keep-in-frame is off: faces may be cropped in this ratio (Ratio → Keep faces in frame)' });
    return out;
  } },
  // ----- edit -----
  { id: 'flash', icon: '⚡', name: 'Flash frames', area: 'edit', check(P) {
    return P.video.flatMap((c, i) => (P.video.length > 1 && clipDur(c) < 0.12 ? [{ sev: 'fix', msg: `Clip ${i + 1} lasts ${(clipDur(c) * 1000) | 0} ms: a flash frame, merged into its neighbour`, fix: () => { const prev = P.video[i - 1] || P.video[i + 1]; const m = P.media[prev.media]; const add = clipDur(c) * (prev.speed || 1); if (prev === P.video[i - 1]) prev.out = Math.min(m.kind === 'image' ? 1e9 : m.duration, prev.out + add); else prev.in = Math.max(0, prev.in - add); P.video = P.video.filter((x) => x !== c); } }] : []));
  } },
  { id: 'transitions', icon: '⧓', name: 'Transitions', area: 'edit', check(P) {
    const out = []; const last = P.video[P.video.length - 1];
    if (last?.transition && last.transition.name !== 'cut') out.push({ sev: 'fix', msg: 'The last clip has a transition into nothing', fix: () => { last.transition = { name: 'cut', dur: 0 }; } });
    P.video.forEach((c, i) => { const n = P.video[i + 1]; if (n && c.transition?.name !== 'cut' && c.transition && (c.transition.dur || 0.5) > 0.9 * Math.min(clipDur(c), clipDur(n))) out.push({ sev: 'fix', msg: `Transition ${i + 1} is longer than its clips: shortened`, fix: () => { c.transition.dur = +(0.4 * Math.min(clipDur(c), clipDur(n))).toFixed(2); } }); });
    const named = P.video.map((c) => c.transition?.name).filter((x) => x && x !== 'cut'); const kinds = new Set(named);
    if (named.length > 6 && kinds.size > 8) out.push({ sev: 'warn', msg: `${kinds.size} different transition types: pros use 2-3 so the edit feels intentional` });
    return out;
  } },
  { id: 'repeat', icon: '🔁', name: 'Repeated shot', area: 'edit', check(P) {
    const out = [];
    P.video.forEach((c, i) => { const n = P.video[i + 1]; if (!n || n.lip || n.media !== c.media || Math.abs(n.in - c.out) < 0.25) return; // a lip-synced clip is never swapped: it must stay at its song moment if (Math.abs(n.in - c.in) > 1.5) return;
      const j = P.video.findIndex((x, k) => k > i + 1 && !x.lip && x.media !== c.media && x.media !== P.video[i + 2]?.media);
      out.push({ sev: j > 0 ? 'fix' : 'warn', msg: `Clips ${i + 1} and ${i + 2} show the same moment twice (jump cut)`, fix: j > 0 ? () => { const a = P.video[i + 1], b = P.video[j]; const da = clipDur(a), db = clipDur(b); P.video[i + 1] = b; P.video[j] = a; const fitB = Math.min(db, da), fitA = Math.min(da, db); b.out = b.in + fitB * (b.speed || 1); a.out = a.in + fitA * (a.speed || 1); } : undefined }); });
    return out;
  } },
  { id: 'trim', icon: '✂️', name: 'Source range', area: 'edit', check(P) {
    return P.video.flatMap((c, i) => { const m = P.media[c.media]; if (!m || m.kind !== 'video') return []; if (c.in >= 0 && c.out <= m.duration + 0.02 && c.out > c.in) return [];
      return [{ sev: 'fix', msg: `Clip ${i + 1} points outside its source video (frozen frame)`, fix: () => { const d = Math.min(c.out - c.in, m.duration); c.in = clamp(c.in, 0, Math.max(0, m.duration - d)); c.out = c.in + Math.max(0.1, d); } }]; });
  } },
  // ----- audio -----
  { id: 'music-cover', icon: '🎵', name: 'Music length', area: 'audio', check(P) {
    const a = music(P); if (!a) return []; const D = layout(P).duration, end = a.start + (a.out - a.in);
    if (end >= D - 0.25) return [];
    const last = P.video[P.video.length - 1]; const over = D - end;
    return [{ sev: last && clipDur(last) > over + 0.3 ? 'fix' : 'warn', msg: `The song stops ${over.toFixed(1)} s before the video ends: silent ending`, fix: last && clipDur(last) > over + 0.3 ? () => { last.out -= over * (last.speed || 1); } : undefined }];
  } },
  { id: 'fades', icon: '🎚', name: 'Audio fades', area: 'audio', check(P) {
    const a = music(P); if (!a) return []; const out = [];
    if (!(a.fadeOut > 0)) out.push({ sev: 'fix', msg: 'The song ends with a hard stop: 1 s fade out added', fix: () => { a.fadeOut = 1; } });
    if (a.in > 1 && !(a.fadeIn > 0)) out.push({ sev: 'fix', msg: 'The song starts mid-bar: 0.15 s fade in removes the click', fix: () => { a.fadeIn = 0.15; } });
    return out;
  } },
  { id: 'duck', icon: '🔉', name: 'Clip sound', area: 'audio', check(P) {
    const a = music(P); if (!a) return [];
    // talking clips and volumes the user set by hand are never lowered: the song ducks under the voices instead
    const vids = P.video.filter((c) => c.kind === 'video' && P.media[c.media]?.hasAudio && (c.vol ?? 1) > 0.5);
    const talk = vids.filter((c) => P.media[c.media]?.speech || c.userVol), loud = vids.filter((c) => !talk.includes(c));
    const out = [];
    if (loud.length && !P.keepClipSound) out.push({ sev: 'fix', msg: `${loud.length} clip(s) play their own sound over the song: lowered to 15 %`, fix: () => { for (const c of loud) c.vol = 0.15; } });
    if (talk.length && !P.duck?.on) out.push({ sev: 'fix', msg: `${talk.length} clip(s) with talking or your own volume: the song now dips under them (auto-duck)`, fix: () => { P.duck = { on: true, level: P.duck?.level ?? 0.3 }; } });
    return out;
  } },
  { id: 'loud', icon: '📢', name: 'Loudness', area: 'audio', check(P) {
    if (P.loudness === undefined) return [{ sev: 'fix', msg: 'Loudness set to -14 LUFS (Spotify/YouTube/Instagram standard)', fix: () => { P.loudness = -14; } }];
    return P.loudness > -8 ? [{ sev: 'fix', msg: `${P.loudness} LUFS is louder than any platform plays: set to -9`, fix: () => { P.loudness = -9; } }] : [];
  } },
  // ----- brand + viral -----
  { id: 'logo', icon: '🩸', name: 'Logo', area: 'brand', check(P) {
    if (P.noLogo || P.brandLogo === false || !getBrand().logo || getBrand().mode === 'none' || P.stickers.some((s) => s.kind === 'logo')) return [];
    const D = layout(P).duration;
    return [{ sev: 'fix', msg: 'No logo: added bottom-right (switch it off in Settings → Brand kit)', fix: () => { P.stickers.push({ id: uid('s'), kind: 'logo', ...logoSrc(), start: 0, end: +D.toFixed(3), ...logoSpot(P.aspect), scale: 0.22, rot: 0, opacity: 0.85, anim: { in: 'fade', out: 'none' } }); } }];
  } },
  { id: 'hook', icon: '🪝', name: 'Hook', area: 'viral', check(P, { hooks = ['Wait for the drop.'] } = {}) {
    if (!isShort(P) && layout(P).duration > 90) return [];
    if (P.text.some((t) => t.start < 1.5 && !LYRIC.test(t) && !/marquee/.test(t.style))) return [];
    const D = layout(P).duration;
    return [{ sev: 'fix', msg: 'No hook in the first 1.5 s (most viewers decide by then): hook added', act: 'hooks', fix: () => { P.text.push({ id: uid('t'), text: hooks[0], style: 'hook', start: 0, end: +Math.min(D, 2.8).toFixed(3), x: 0.5, y: 0.33, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' } }); } }];
  } },
  { id: 'retention', icon: '🧲', name: 'Retention', area: 'viral', check(P) {
    if (!isShort(P) || layout(P).duration > 90 || !P.video.length) return [];
    const r = retentionReport(P); const out = [];
    if (r.gaps) out.push({ sev: 'fix', msg: `${r.gaps} dead stretch(es) over 3 s: zoom punches/flashes added on the beat`, fix: () => { fillGaps(P); } });
    if (!r.loop && layout(P).duration <= 60 && P.video.length >= 3) { const probe = structuredClone(P); if (loopSeam(probe)) out.push({ sev: 'info', msg: 'Tip: end on the frames just before your first shot so replays loop seamlessly (Retention templates do it for you)' }); }
    if (r.firstCut > 1.8) out.push({ sev: 'warn', msg: `First cut at ${r.firstCut.toFixed(1)} s: viewers decide in the first second (try a faster template)` });
    return out;
  } },
  { id: 'shots', icon: '🎬', name: 'Editing grammar', area: 'edit', check(P) {
    if (P.video.length < 6) return [];
    const g = grammarReport(P, layout(P)); const out = [];
    if (g.jumpCuts) out.push({ sev: 'warn', msg: `${g.jumpCuts} jump cut(s): the same take continues across a cut (add a cutaway or a transition)` });
    if (g.sameScale > P.video.length * 0.4) out.push({ sev: 'info', msg: `${g.sameScale} cuts stay on the same shot size of the same take: mix wide, medium and close shots` });
    return out;
  } },
  { id: 'pacing', icon: '🏃', name: 'Pacing', area: 'viral', check(P) {
    const L = layout(P), D = L.duration; if (!P.video.length) return [];
    const shots = P.video.map((c, i) => (L.starts[i + 1] ?? D) - L.starts[i]); const m = med(shots); const out = [];
    if (isShort(P) && D <= 60 && m > 2.5) out.push({ sev: 'warn', msg: `Median shot ${m.toFixed(1)} s: short-form hits harder under 2 s (try a faster template)`, act: 'reedit-short' });
    if (isShort(P) && shots[0] > 3) out.push({ sev: 'warn', msg: `First shot lasts ${shots[0].toFixed(1)} s: cut by 2 s to keep the scroll` });
    return out;
  } },
  { id: 'length', icon: '⏳', name: 'Length', area: 'viral', check(P) {
    const D = layout(P).duration;
    if (P.aspect === '9:16' && D > 90) return [{ sev: 'warn', msg: `${Math.round(D)} s is long for Reels/TikTok: export a 15-30 s chorus cut too`, act: 'reedit-short' }];
    if (D < 5 && P.video.length) return [{ sev: 'warn', msg: `${D.toFixed(1)} s is too short to count as a view on most platforms (aim for 7 s+)` }];
    return [];
  } },
  { id: 'caption', icon: '#️⃣', name: 'Caption', area: 'viral', check(P, { tags } = {}) {
    const B = getBrand(); tags ||= B.tags.slice(0, 4);
    if (!P.caption) return [{ sev: 'warn', msg: `No caption yet: the Caption bot writes one${B.site ? ' with your link line' : ''}`, act: 'caption' }];
    const out = []; const n = (P.caption.match(/#[\p{L}0-9_]+/gu) || []).length;
    if (B.site && !P.caption.includes(B.site)) out.push({ sev: 'fix', msg: 'Caption is missing your link line', fix: () => { P.caption = `${P.caption.trim()}\n\nFull song: ${B.site}`; } });
    if (n < 3) out.push({ sev: 'fix', msg: `${n} hashtag(s): 3-8 reach the right people`, fix: () => { const have = new Set((P.caption.match(/#[\p{L}0-9_]+/gu) || []).map((x) => x.toLowerCase())); P.caption = `${P.caption.trim()}\n${tags.filter((x) => !have.has(x)).slice(0, 4 - n + 1).join(' ')}`; } });
    if (n > 8) out.push({ sev: 'fix', msg: `${n} hashtags look like spam: trimmed to 8`, fix: () => { let k = 0; P.caption = P.caption.replace(/\s?#[\p{L}0-9_]+/gu, (m) => (++k > 8 ? '' : m)); } });
    if (!/\?/.test(P.caption)) out.push({ sev: 'tip', msg: 'Ask a question in the caption: comments push reach' });
    if (Object.values(P.media).some((m) => m.ai) && !/\bAI\b/.test(P.caption)) out.push({ sev: 'fix', msg: 'Uses AI-made footage: "Made with AI" label added', fix: () => { P.caption = `${P.caption.trim()}\nMade with AI.`; } });
    return out;
  } },
];

/** Run the army. ctx: { speller, hooks, tags }. Returns issues with the bot that raised them. */
export function audit(P, ctx = {}) {
  const out = [];
  for (const b of ARMY) {
    try { for (const it of b.check(P, ctx)) out.push({ ...it, bot: b.id, icon: b.icon, name: b.name, area: b.area }); }
    catch (e) { out.push({ bot: b.id, icon: b.icon, name: b.name, area: b.area, sev: 'warn', msg: `check failed: ${e.message}` }); }
  }
  return out;
}
/** Apply every fix, re-check, up to 3 passes. Returns { fixed: [issue], left: [issue], score }. */
export function autoFix(P, ctx = {}) {
  const fixed = [];
  for (let pass = 0; pass < 3; pass++) {
    const todo = audit(P, ctx).filter((i) => i.fix); if (!todo.length) break;
    for (const it of todo) { try { it.fix(); fixed.push(it); } catch (e) { console.warn('fix failed', it.bot, e.message); } }
    relockLip(P); // fixes can change lengths before a lip-synced take: put it back on its song moment
  }
  const left = audit(P, ctx);
  return { fixed, left, score: scoreOf(left) };
}
/** 0-100: 100 minus 8 per open fixable issue, 4 per warning, 1 per tip. */
export function scoreOf(issues) { return Math.max(0, 100 - issues.reduce((a, i) => a + (i.fix ? 8 : i.sev === 'warn' ? 4 : 1), 0)); }
