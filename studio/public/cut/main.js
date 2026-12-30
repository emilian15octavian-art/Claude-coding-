// BD316 Studio: CapCut-style editor that runs entirely on the phone (Android app) or the PC browser.
// Home -> templates/AutoCut/new project -> editor (preview, multi-track timeline, tool panels) -> export.
import { BLENDS, MASKS, KEY_PRESETS } from './pip.js';
import { TEXT_TEMPLATES, PLATFORM_UI, SAFE_BOX, balanceLines } from './textkit.js';
import { AFX_PRESETS } from './audiofx.js';
import { viralMoments } from './viral.js';
import { frameStats, mergeStats, autoEnhance, matchTo } from './colorai.js';
import { TEMPLATES, CATEGORIES, findTemplate, formatToTemplate } from './templates.js';
import { SFX_LIST, SFX_CATS } from './sfx.js';
import { LOOKS, lutFromFn } from './filters.js';
import { photoTo3D, DEPTH_MOVES, DEPTH_MOVE_NAMES } from './depth.js';
import { searchTemplates, songFit, refFromSeries, matchReference, templateFromReference } from './tplfind.js';
import { freezeAt, newProject, layout, clipDur, frameSize, splitAt, History, uid, ASPECTS, RAMPS, frameAt, CAMERA_MOVES } from './timeline.js';
import { importFiles, getBlob, audioBuffer, peaksOf, storageInfo, deleteBlob } from './media.js';
import { autoEdit, placeLyrics, placeLyricsTimed, isLyric, logoSpot } from './autoedit.js';
import { MODELS as LYRIC_MODELS } from './lyricsai.js';
import { Player } from './player.js';
import { Compositor, loadTransitions } from './gl.js';
import { STYLES, FONTS, TEXT_ANIMS, PRO_BARS, loadFonts, keyed, EASE_NAMES } from './overlay.js';
import { PRO_TITLES, proTitleItem } from './protitles.js';
import { recipeToTitle } from './fusion.js';
import { surprise, mutate, HOOK_IDEAS } from './generator.js';
import { ARCS, applyLookArc } from './lookarc.js';
import { placeSfxArc } from './sfxdirector.js';
import { pickSfxBank } from './sfxroles.js';
import { FX_LIST, FX_CATS, HELD_FX } from './fxbank.js';
import { LOOK_CATS, ADJ_PRESETS } from './looksbank.js';
import { exportVideo, saveVideo, shareVideo, mixAudio } from './export.js';
import * as store from './store.js';
import { wheelToRgb, rgbToWheel, scopeImage, scopeStats } from './colorui.js';
import { BOTS, findBot, llmLabel, recommendTemplate, preflight } from './assistant.js';
import { roleOf } from './autoedit.js';
import { getBrand, setBrand, cleanTags, hasLogo, brandText, logoSrc } from './brand.js';

const VERSION = '8.0.0';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'dataset' && typeof v === 'object') { for (const [dk, dv] of Object.entries(v)) if (dv !== undefined && dv !== null) e.dataset[dk] = dv; }
    else if (k === 'html') e.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
/** Editor timecode MM:SS:FF (frames, like an NLE). */
const tc = (s) => { const f = P?.fps || 30, n = Math.round(Math.max(0, s || 0) * f), fr = n % f, sec = Math.floor(n / f); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}:${String(fr).padStart(2, '0')}`; };
const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0')}`; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- feedback ----------
let toastT = 0;
export function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
let busyAbort = null;
function busy(text, frac = null, sub = '', cancellable = false) {
  const b = $('#busy'); if (text === false) { b.hidden = true; busyAbort = null; return; }
  b.hidden = false; $('#busyText').textContent = text; $('#busySub').textContent = sub || '';
  $('#busyBar').style.width = frac === null ? '100%' : `${Math.round(clamp(frac, 0, 1) * 100)}%`; $('#busyBar').classList.toggle('indet', frac === null);
  $('#busyCancel').hidden = !cancellable;
}
$('#busyCancel').onclick = () => busyAbort?.abort();
function modal(build) {
  const m = $('#modal'), box = $('#modalBox'); box.replaceChildren(); box.className = 'modalBox'; m.hidden = false;
  const close = () => { m.hidden = true; box.replaceChildren(); };
  build(box, close); m.onclick = (e) => { if (e.target === m) close(); };
  return close;
}
function confirmBox(text, yes = 'OK') { return new Promise((res) => modal((b, close) => { b.append(h('p', {}, text), h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: () => { close(); res(false); } }, 'Cancel'), h('button', { class: 'pill red', onclick: () => { close(); res(true); } }, yes))); })); }
window.addEventListener('error', (e) => toast(`Error: ${e.message}`, 5000));
window.addEventListener('unhandledrejection', (e) => toast(`Error: ${e.reason?.message || e.reason}`, 5000));

// ---------- navigation ----------
const screens = ['home', 'templates', 'sounds', 'photo', 'settings', 'editor'];
let navStack = ['home'];
function go(name, push = true) {
  if (name === 'pc') { location.href = 'pro.html'; return; }
  for (const s of screens) $(`#${s}`).hidden = s !== name;
  $('#bottomNav').hidden = name === 'editor';
  for (const b of $$('#bottomNav button')) b.toggleAttribute('aria-current', b.dataset.nav === name);
  document.body.dataset.screen = name;
  if (push && navStack.at(-1) !== name) navStack.push(name);
  if (name === 'home') renderHome();
  if (name === 'templates') renderTemplates();
  if (name === 'sounds') { renderSounds($('#sndList'), $('#sndCats')); if (!dvSfx.length) loadDvPacks().then((ok) => { if (ok && document.body.dataset.screen === 'sounds') renderSounds($('#sndList'), $('#sndCats')); }); }
  if (name === 'photo') openPhoto();
  if (name === 'settings') renderSettings();
}
function back() { navStack.pop(); go(navStack.at(-1) || 'home', false); }
$$('[data-back]').forEach((b) => (b.onclick = back));
$$('#bottomNav button').forEach((b) => (b.onclick = () => go(b.dataset.nav)));
$('#hSettings').onclick = () => go('settings');
window.addEventListener('popstate', () => { if (!$('#modal').hidden) { $('#modal').hidden = true; return; } if (!$('#sheet').hidden) { closeSheet(); return; } if (navStack.length > 1) back(); });

// ---------- file picking ----------
// On the phone app: clips and photos come ONLY from the Gallery (Android Photo Picker),
// songs from the audio picker. In a browser: the same split with two file inputs.
const KINDS = { any: '*/*', visual: 'video/*,image/*', image: 'image/*', video: 'video/*', audio: 'audio/*', cube: '.cube', pack: '.zip,.drfx,.cube,.setting,.wav,.mp3,.m4a,.aif,.aiff,.flac,.ogg' };
const nativePicker = () => (window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.FilePicker) || null;
// Gallery files are streamed into app storage (OPFS) so a 2 GB phone video never sits in memory;
// browsers without OPFS writable streams fall back to an in-memory blob.
async function nativeToFiles(list) {
  const out = []; let inbox = null;
  try { inbox = await (await navigator.storage.getDirectory()).getDirectoryHandle('incoming', { create: true }); for await (const k of inbox.keys()) await inbox.removeEntry(k).catch(() => null); } catch { inbox = null; }
  for (const [i, f] of (list || []).entries()) {
    const url = f.webPath || (f.path && window.Capacitor.convertFileSrc(f.path)); if (!url) continue;
    busy('Reading from your gallery', i / list.length, f.name || '');
    const res = await fetch(url); if (!res.ok) { toast(`Could not read ${f.name || 'a file'} (${res.status})`); continue; }
    const meta = { type: f.mimeType || res.headers.get('content-type') || '', lastModified: f.modifiedAt || Date.now() }; const name = f.name || `media-${i + 1}`;
    let file = null;
    if (inbox && res.body) {
      try { const fh = await inbox.getFileHandle(`${i}-${name.replace(/[^\w.-]/g, '_')}`, { create: true }); const w = await fh.createWritable(); await res.body.pipeTo(w); file = new File([await fh.getFile()], name, meta); }
      catch (e) { console.warn('stream to storage failed, using memory', e.message); }
    }
    out.push(file || new File([await (await fetch(url)).blob()], name, meta));
  }
  return out;
}
function inputPick(accept, multiple) {
  return new Promise((res) => { const i = $('#filePick'); i.accept = accept; i.multiple = multiple; i.value = ''; i.onchange = () => res([...i.files]); i.oncancel = () => res([]); i.click(); });
}
async function pickFiles(kind = 'visual', multiple = true) {
  const FP = nativePicker();
  if (!FP) return inputPick(KINDS[kind] || KINDS.visual, multiple);
  try {
    let r;
    if (kind === 'visual') r = await FP.pickMedia({ limit: multiple ? 0 : 1, readData: false, skipTranscoding: true });
    else if (kind === 'image') r = await FP.pickImages({ limit: multiple ? 0 : 1, readData: false, skipTranscoding: true });
    else if (kind === 'video') r = await FP.pickVideos({ limit: multiple ? 0 : 1, readData: false, skipTranscoding: true });
    else if (kind === 'audio') r = await FP.pickFiles({ types: ['audio/*'], limit: multiple ? 0 : 1, readData: false });
    else r = await FP.pickFiles({ limit: multiple ? 0 : 1, readData: false });
    const files = await nativeToFiles(r?.files); busy(false);
    return kind === 'cube' ? files.filter((f) => /\.cube$/i.test(f.name)) : files;
  } catch (e) { busy(false); if (!/cancel/i.test(e?.message || '')) toast(`Picker: ${e?.message || e}`, 4000); return []; }
}
// Gallery first (clips + photos), then one optional song: from the phone, from the library, or none.
async function pickClipsAndSong() {
  const vis = await pickFiles('visual', true); if (!vis.length) return { media: [], errors: [] };
  const r = await importWithUi(vis);
  const s = await pickSong(`${r.media.length} clip(s) ready. Add your song?`); r.media.push(...s.media); r.errors.push(...s.errors);
  return r;
}
// One optional song: from the phone, from the library, or none.
async function pickSong(title = 'Add your song?', allowNone = true) {
  const lib = (await store.listMedia()).filter((m) => m.kind === 'audio' && !m.isSfx);
  const choice = await new Promise((res) => modal((b, close) => b.append(h('h3', {}, title), h('p', { class: 'hint' }, allowNone ? 'The edit cuts on its beats. Skip it to keep the clips\' own sound.' : 'Lyrics are timed to this song.'),
    h('button', { class: 'menuBtn', onclick: () => { close(); res('phone'); } }, '♫ Pick a song from the phone'),
    ...lib.slice(0, 6).map((m) => h('button', { class: 'menuBtn', onclick: () => { close(); res(m); } }, `♪ ${m.name}`)),
    h('button', { class: 'menuBtn ghost', onclick: () => { close(); res(null); } }, allowNone ? 'No song' : 'Cancel'))));
  if (choice === 'phone') return importWithUi(await pickFiles('audio', false));
  return { media: choice ? [choice] : [], errors: [] };
}
async function importWithUi(files, opts = {}) {
  if (!files.length) return { media: [], errors: [] };
  busy('Importing', 0);
  const r = await importFiles(files, (text, frac) => busy('Importing your media', frac, text), opts);
  for (const m of r.media) await store.saveMedia(m);
  if (nativePicker()) { try { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('incoming'); for await (const k of d.keys()) await d.removeEntry(k).catch(() => null); } catch { /* no inbox yet */ } }
  busy(false);
  if (r.errors.length) toast(`${r.errors.length} file(s) skipped: ${r.errors.map((e) => `${e.name} (${e.error})`).join('; ')}`, 7000);
  return r;
}

// ---------- GOOGLE DRIVE (v5): phone alone, no PC ----------
const DRIVE_HINT = 'Your own Drive: tap "Browse Drive" — the Android picker opens, tap ☰ → Drive. Shared links: paste them below (folders need the free API key in Settings).';
/** Route downloaded/picked files: clips + photos + songs into the library, packs into the pack importer, .txt/.lrc into the lyric sheet. */
async function routeDriveFiles(files) {
  const { routeFiles } = await import('./drive.js'); const r = routeFiles(files); const out = { media: [], pack: null, lyrics: 0, skipped: r.skip.length };
  if (r.media.length || r.song.length) out.media = (await importWithUi([...r.media, ...r.song])).media;
  if (r.pack.length) out.pack = await importPackFlow(r.pack);
  if (r.lyrics.length) { const txt = (await Promise.all(r.lyrics.map((f) => f.text()))).join('\n').replace(/^\[\d+:\d+(?:\.\d+)?\]/gm, '').replace(/^\d+\s*$|^\d\d:\d\d:\d\d,\d+ --> .*$/gm, '').replace(/\n{3,}/g, '\n\n').trim(); localStorage.setItem('lyricSheet', txt); if (P) { P.lyricSheet = txt; commit('Lyric sheet from Drive'); } out.lyrics = r.lyrics.length; }
  return out;
}
/** Paste Drive links (files or shared folders) → list → tick → download → route. */
async function driveLinkFlow(text) {
  const D = await import('./drive.js'); const ids = D.parseDriveLinks(text); const key = localStorage.getItem('driveKey') || '';
  if (!ids.length) { toast('No Google Drive link found in that text', 4000); return null; }
  try {
    busy('Reading Drive', null, `${ids.length} link(s)`); let items = [];
    for (const l of ids) {
      if (l.kind === 'folder') items.push(...await D.listDriveFolder(l.id, key, { onProgress: (n) => busy('Reading Drive folder', null, `${n} file(s) found`) }));
      else if (l.kind === 'doc') { toast('Google Docs: use File → Download → .txt in the Docs app, then pick the .txt here', 6000); }
      else items.push(await D.driveFileMeta(l.id, key));
    }
    busy(false);
    items = items.filter((f) => D.routeOf(f.name, f.path || f.name) !== 'skip' || !f.path);
    if (!items.length) { toast('Nothing usable in that link (videos, photos, songs, LUT/title/SFX packs, .txt lyrics)', 5000); return null; }
    let pick = items;
    if (items.length > 1) {
      pick = await new Promise((res) => modal((b, close) => {
        const sel = new Set(items.map((_, i) => i)); const groups = {}; items.forEach((f, i) => (groups[D.routeOf(f.name, f.path || f.name)] ||= []).push(i));
        const label = { media: 'Clips & photos', song: 'Songs', pack: 'Packs (LUTs / titles / sounds)', lyrics: 'Lyric sheets' };
        const mb = (n) => (n ? ` · ${(n / 1e6).toFixed(n > 1e7 ? 0 : 1)} MB` : '');
        b.append(h('h3', {}, `Drive: ${items.length} file(s)`), h('p', { class: 'hint' }, 'Untick what you don\'t want. Big videos download straight to the phone.'),
          h('div', { class: 'drvList' }, ...Object.entries(groups).flatMap(([g, ix]) => [h('b', { class: 'drvG' }, `${label[g] || 'Other'} (${ix.length})`), ...ix.slice(0, 300).map((i) => h('label', { class: 'drvRow' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => (e.target.checked ? sel.add(i) : sel.delete(i)) }), ` ${items[i].path || items[i].name}${mb(items[i].size)}`))])),
          h('div', { class: 'row' }, h('button', { class: 'pill red', onclick: () => { close(); res(items.filter((_, i) => sel.has(i))); } }, '⇩ Download'), h('button', { class: 'pill ghost', onclick: () => { close(); res([]); } }, 'Cancel')));
      }));
    }
    if (!pick.length) return null;
    const files = []; const errs = [];
    for (let i = 0; i < pick.length; i++) {
      try { files.push(await D.downloadDriveFile(pick[i], { key, onProgress: (f) => busy(`Downloading ${i + 1}/${pick.length}`, f, pick[i].name) })); busy(`Downloading ${i + 1}/${pick.length}`, 1, pick[i].name); }
      catch (e) { errs.push(`${pick[i].name}: ${e.message}`); }
    }
    busy(false); if (errs.length) toast(`${errs.length} not downloaded: ${errs.slice(0, 2).join(' · ')}`, 8000);
    if (!files.length) return null;
    const r = await routeDriveFiles(files);
    toast(`From Drive: ${r.media.length} media${r.pack ? ` · pack ${r.pack.luts} LUTs/${r.pack.titles} titles/${r.pack.sounds} sounds` : ''}${r.lyrics ? ' · lyric sheet saved' : ''}`, 6000);
    return r;
  } catch (e) { busy(false); toast(/fetch|network|Failed/i.test(e.message) ? 'No internet connection to Google Drive' : e.message, 7000); return null; }
}
async function driveFlow() {
  return new Promise((res) => modal((b, close) => b.append(h('h3', {}, '☁ Google Drive'), h('p', { class: 'hint' }, DRIVE_HINT),
    h('button', { class: 'menuBtn', onclick: async () => { close(); const f = await pickFiles('any', true); res(f.length ? await routeDriveFiles(f) : null); } }, '📂 Browse Drive (and any other storage)'),
    h('textarea', { id: 'drvLinks', rows: 3, placeholder: 'Paste Drive links: files or shared folders (one or many)' }),
    h('button', { class: 'menuBtn', onclick: async () => { const t = $('#drvLinks').value; close(); res(await driveLinkFlow(t)); } }, '⇩ Import from links'),
    h('button', { class: 'menuBtn ghost', onclick: () => { close(); res(null); } }, 'Close'))));
}

// ---------- HOME ----------
let homeCat = 'foryou';
function tplCard(t, onPick) {
  const [c1, c2] = t.color || ['#e5383b', '#000'];
  return h('button', { class: 'tpl', onclick: () => onPick(t) },
    h('div', { class: 'tplPrev', style: { background: t.thumb ? `center/cover url(${t.thumb})` : `linear-gradient(135deg, ${c2}, ${c1} 55%, ${c2})` } }, h('span', { class: 'tplBadge' }, t.format ? 'FORMAT' : t.signature ? `BD316 · ${t.aspect}` : t.aspect), h('span', { class: 'tplBeat' }, t.format ? '✎' : t.phases ? 'AI phases' : `${t.beats}♪`)),
    h('b', {}, t.name), h('small', {}, t.desc.slice(0, 70)));
}
async function renderHome() {
  const cats = $('#homeCats'); cats.replaceChildren(...CATEGORIES.map((c) => h('button', { class: `chip${c.id === homeCat ? ' on' : ''}`, onclick: () => { homeCat = c.id; renderHome(); } }, c.name)));
  $('#homeTpls').replaceChildren(...allTemplates().filter((t) => t.cat.includes(homeCat)).map((t) => tplCard(t, openTemplate)));
  const list = await store.listProjects().catch(() => []);
  $('#draftCount').textContent = list.length ? `${list.length}` : '';
  $('#drafts').replaceChildren(...(list.length ? list.map((p) => {
    const thumb = Object.values(p.media || {}).find((m) => m.thumbs?.length)?.thumbs[0];
    return h('div', { class: 'draft' },
      h('button', { class: 'dthumb', style: thumb ? { backgroundImage: `url(${thumb})` } : {}, onclick: () => openProject(p.id) }, h('span', {}, fmt(layout(p).duration))),
      h('div', { class: 'dmeta', onclick: () => openProject(p.id) }, h('b', {}, p.name), h('small', {}, `${p.aspect} · ${new Date(p.updated).toLocaleDateString()}`)),
      h('button', { class: 'icon', 'aria-label': 'More', onclick: () => draftMenu(p) }, '⋯'));
  }) : [h('p', { class: 'hint pad' }, 'No drafts yet. Tap New project, or pick a template.')]));
}
function draftMenu(p) {
  modal((b, close) => b.append(h('h3', {}, p.name),
    h('button', { class: 'menuBtn', onclick: async () => { const n = prompt('Name', p.name); if (n) { p.name = n; await store.saveProject(p); } close(); renderHome(); } }, '✎ Rename'),
    h('button', { class: 'menuBtn', onclick: async () => { const c = structuredClone(p); c.id = uid('p'); c.name = `${p.name} copy`; await store.saveProject(c); close(); renderHome(); } }, '⧉ Duplicate'),
    h('button', { class: 'menuBtn danger', onclick: async () => { if (await confirmBox(`Delete "${p.name}"? Your media stays in the library.`, 'Delete')) { await store.deleteProject(p.id); renderHome(); } close(); } }, '🗑 Delete')));
}
/** Unique, readable draft names: "Edit · 30 Dec 14:05" (v9: every draft was called the same). */
const draftName = (kind = 'Edit') => `${kind} · ${new Date().toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
$('#newProject').onclick = async () => {
  const { media } = await importWithUi(await pickFiles('visual'), { deferTrack: true }); if (!media.length) return;
  const p = newProject({ name: draftName() });
  addMediaToProject(p, media);
  await store.saveProject(p); openProject(p.id, p);
};
$$('.quick button, .sect .link').forEach((b) => (b.onclick = () => {
  const a = b.dataset.act;
  if (a === 'autocut') autoCutFlow();
  else if (a === 'director') directorFlow();
  else if (a === 'import') libraryPicker();
  else if (a === 'clipper') clipperFlow();
  else if (a === 'lyricstudio') lyricStudioFlow();
  else if (a === 'drive') driveFlow();
  else go(a);
}));

/** Faces and people are found in the background after a manual import, so the editor opens at once (v9: 10 clips blocked it for 185 s). */
let trackBusy = false;
async function trackPending() {
  if (trackBusy || !P) return; trackBusy = true; const chip = $('#trackChip');
  try {
    for (;;) {
      const todo = P ? Object.values(P.media).filter((m) => m.trackPending) : []; if (!todo.length) break;
      const m = todo[0]; if (chip) { chip.hidden = false; chip.textContent = `👤 Finding faces · ${todo.length} left`; }
      try { const blob = await getBlob(m.id); const { trackSubjects } = await import('./ai.js'); m.track = await trackSubjects(blob, m.kind, m.duration || 3); }
      catch (e) { m.track = []; m.trackError = e.message; }
      delete m.trackPending; await store.saveMedia(m); editorPlayer?.draw();
    }
  } finally { trackBusy = false; if (chip) chip.hidden = true; }
}
function addMediaToProject(p, media, at = p.video.length) {
  const vis = media.filter((m) => m.kind === 'video' || m.kind === 'image'); const songs = media.filter((m) => m.kind === 'audio');
  for (const m of media) p.media[m.id] = m;
  const clips = vis.map((m) => ({ id: uid('c'), media: m.id, kind: m.kind, in: 0, out: m.kind === 'image' ? 3 : m.duration, speed: 1, ramp: 'none', vol: 1, fit: 'cover', scale: 1, x: 0, y: 0, rot: 0, zoom: m.kind === 'image' ? 'kenburns' : 'none', filter: { id: 'inherit', amt: 1 }, adj: {}, fx: {}, anim: { in: 'none', out: 'none' }, transition: { name: 'cut', dur: 0 } }));
  // a new edit follows its footage: mostly landscape clips -> 16:9 (v9: the check ran after the clips were added, so it never fired)
  const fresh = !p.video.length, vids = vis.filter((m) => m.kind === 'video' && m.w && m.h);
  p.video.splice(at, 0, ...clips);
  if (fresh && vids.length && vids.filter((m) => m.w / m.h > 1.2).length > vids.length / 2) p.aspect = '16:9';
  for (const s of songs) { p.audio.push({ id: uid('a'), kind: 'music', media: s.id, start: 0, in: 0, out: s.duration, vol: 1, fadeIn: 0, fadeOut: 1 }); p.beats = p.beats || { bpm: s.analysis?.bpm, beats: s.analysis?.beats || [], downbeats: s.analysis?.downbeats || [] }; }
  for (const l of media.filter((m) => m.kind === 'lut')) { pcLuts.push({ id: l.id, name: l.name.replace(/\.cube$/i, ''), pack: 'My LUTs', text: l.text }); }
}

// ---------- PACKS (v4): your Drive packs imported on the phone, kept in the app ----------
let packTitles = []; // analysed Fusion titles (fusion.js recipes)
const hashId = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
async function loadPacks() {
  const luts = await store.getKV('packLuts', []); for (const l of luts) if (!pcLuts.some((x) => x.id === l.id)) pcLuts.push(l);
  packTitles = await store.getKV('proTitles', []);
  setTimeout(() => loadDvPacks(), 2500); // after the first screen is up: the LUT table is ~40 MB decoded
}
/** Dip's DaVinci packs built into the app (compressed): 2000+ LUTs and 1700+ sounds, offline. */
let dvSfx = []; let dvReady = null;
function loadDvPacks() {
  if (dvReady) return dvReady;
  dvReady = (async () => {
    try {
      const D = await import('./dvpacks.js'); if (!(await D.dvAvailable())) return false;
      const idx = await D.dvLuts();
      idx.forEach((x, i) => { const id = `dv-${i}`; if (!pcLuts.some((l) => l.id === id)) pcLuts.push({ id, dv: i, name: x.n, pack: x.p, sub: x.s }); });
      const { sfxCategory } = await import('./sfxroles.js');
      dvSfx = (await D.dvSounds()).map((s, i) => ({ id: `dvs-${i}`, name: s.n, pack: s.p, src: s.src, f: s.f, category: sfxCategory(`${s.n} ${s.src}`) }));
      Compositor.dvSource = D.dvLutDataSync; editorPlayer?.draw?.();
      return true;
    } catch (e) { console.warn('dv packs', e.message); return false; }
  })();
  return dvReady;
}
const dvSfxCache = new Map();
async function dvSfxMedia(s) {
  if (dvSfxCache.has(s.id)) return dvSfxCache.get(s.id);
  const old = (await store.listMedia()).find((m) => m.dvId === s.id); if (old) { dvSfxCache.set(s.id, old); return old; }
  const { dvSoundFile } = await import('./dvpacks.js'); const f = await dvSoundFile(s);
  const { media } = await importFiles([Object.assign(f, { category: s.category, pack: s.pack })], undefined, { sfx: true }); const m = media[0]; m.dvId = s.id; await store.saveMedia(m); dvSfxCache.set(s.id, m); return m;
}
async function importPackFlow(given) {
  const files = given || await pickFiles('pack', true); if (!files.length) return null;
  busy('Opening pack', null, 'LUTs · DaVinci titles · sounds');
  try {
    const { importPacks } = await import('./packs.js'); const { parseCube } = await import('./filters.js');
    const r = await importPacks(files);
    const saved = await store.getKV('packLuts', []); let nl = 0;
    for (const l of r.luts) { const id = `lut-${hashId(`${l.pack}/${l.name}`)}`; if (saved.some((x) => x.id === id)) continue; try { parseCube(l.text); } catch { r.skipped++; continue; } const e = { id, name: l.name, pack: l.pack, text: l.text }; saved.push(e); pcLuts.push(e); nl++; }
    await store.setKV('packLuts', saved);
    const tt = await store.getKV('proTitles', []); let nt = 0;
    for (const t of r.titles) if (!tt.some((x) => x.pack === t.pack && x.name === t.name)) { tt.push(t); nt++; }
    await store.setKV('proTitles', tt); packTitles = tt;
    let ns = 0; if (r.sounds.length) { const res = await importFiles(r.sounds, (txt, f) => busy('Importing sounds', f, txt), { sfx: true }); for (const m of res.media) await store.saveMedia(m); ns = res.media.length; }
    busy(false); toast(`Pack imported: ${nl} LUTs · ${nt} DaVinci titles · ${ns} sounds${r.skipped ? ` · ${r.skipped} other file(s) skipped` : ''}`, 6000);
    return { luts: nl, titles: nt, sounds: ns };
  } catch (e) { busy(false); toast(`Pack: ${e.message}`, 6000); return null; }
}
/** Sound bank for the SFX Director: your pack sounds (phone + PC) by category, else built-ins. */
async function sfxBankFor(seed = 1) {
  const mine = (await store.listMedia()).filter((m) => m.isSfx).map((m) => ({ id: m.id, category: m.category, media: m }));
  await loadDvPacks();
  const bank = pickSfxBank([...mine, ...pcSfx.map((x) => ({ ...x, pc: true })), ...dvSfx.map((x) => ({ ...x, dv: true }))], seed);
  for (const [k, v] of Object.entries(bank)) if (v.dv) { try { bank[k] = { media: await dvSfxMedia(v) }; } catch { bank[k] = { id: 'whoosh', builtin: true }; } }
  for (const [k, v] of Object.entries(bank)) if (v.pc) { try { bank[k] = { media: await pcSfxMedia(v) }; } catch { bank[k] = { id: v.builtin || 'whoosh', builtin: true }; } }
  return bank;
}
/** Settings-driven options for every auto-edit: brand logo, packs, look arc and SFX defaults. */
async function editOpts(t) {
  await loadDvPacks();
  const logo = localStorage.getItem('logoDefault') !== 'off' && hasLogo();
  const arcPref = localStorage.getItem('lookArcDefault') || 'template';
  return {
    brandLogo: logo, logoCorner: localStorage.getItem('logoCorner') || undefined, logoScale: +(localStorage.getItem('logoScale') || 0) || undefined,
    luts: pcLuts.map((l) => ({ id: l.id, name: l.name, pack: l.pack })),
    lookArc: arcPref === 'template' ? undefined : arcPref === 'off' ? false : arcPref,
    sfxBank: (t.sfxArc || localStorage.getItem('sfxArcDefault')) ? await sfxBankFor(t.seed || 1) : undefined,
    sfxArc: t.sfxArc ? undefined : localStorage.getItem('sfxArcDefault') || undefined,
    retention: localStorage.getItem('retentionDefault') === 'off' ? false : undefined,
    seed: t.seed || 1,
  };
}

// ---------- TEMPLATES ----------
let tplCat = 'foryou'; let pcFormats = []; let pcLuts = []; let pcSfx = [];
let labIdeas = null; let myTemplates = JSON.parse(localStorage.getItem('myTemplates') || '[]');
const allTemplates = () => [...TEMPLATES, ...myTemplates, ...pcFormats.map(formatToTemplate)];
function labCard(t) {
  return h('div', { class: 'labCard' }, tplCard(t, openTemplate),
    h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => { labIdeas = [mutate(t, 1), mutate(t, 2), mutate(t, 3)]; renderTemplates(); } }, '♻ More like this'),
      myTemplates.some((x) => x.id === t.id) ? h('button', { class: 'pill ghost', disabled: true }, '★ Saved')
        : h('button', { class: 'pill ghost', onclick: () => { myTemplates.push({ ...t, cat: ['lab', 'foryou'] }); localStorage.setItem('myTemplates', JSON.stringify(myTemplates)); toast(`★ Saved "${t.name}" to For you`); renderTemplates(); } }, '★ Save')));
}
function renderLab(grid) {
  const aspect = localStorage.getItem('labAspect') || '9:16'; if (!labIdeas) labIdeas = surprise(Date.now() % 1e6, 6, { aspect });
  grid.replaceChildren(
    h('div', { class: 'labBar' }, h('b', {}, '🧪 Template Lab'), h('p', { class: 'hint' }, 'New templates invented from your packs: pacing × transitions × effects × LUT arc × Pro title × SFX × hook idea. Tap one to use it, ♻ for variations, ★ to keep it.'),
      h('div', { class: 'row wrap' }, h('button', { class: 'pill red', onclick: () => { labIdeas = surprise(Date.now() % 1e6, 6, { aspect }); renderTemplates(); } }, '🎲 Surprise me'),
        h('button', { class: 'pill ghost', onclick: () => { labIdeas = surprise(Date.now() % 1e6, 4, { long: true }); renderTemplates(); } }, '🎬 Long-form ideas'),
        ...['9:16', '16:9', '1:1'].map((a) => h('button', { class: `chip${aspect === a ? ' on' : ''}`, onclick: () => { localStorage.setItem('labAspect', a); labIdeas = surprise(Date.now() % 1e6, 6, { aspect: a }); renderTemplates(); } }, a))),
      h('details', {}, h('summary', {}, `💡 ${HOOK_IDEAS.length} hook ideas`), h('p', { class: 'hint' }, HOOK_IDEAS.join(' · ')))),
    ...labIdeas.map(labCard),
    ...(myTemplates.length ? [h('h4', { class: 'labMine' }, `★ Saved (${myTemplates.length})`), ...myTemplates.map((t) => h('div', { class: 'labCard' }, tplCard(t, openTemplate), h('button', { class: 'pill ghost', onclick: () => { myTemplates = myTemplates.filter((x) => x.id !== t.id); localStorage.setItem('myTemplates', JSON.stringify(myTemplates)); renderTemplates(); } }, 'Remove')))] : []));
}
let tplQuery = '', tplRanked = null;
$('#tplSearch')?.addEventListener('input', (e) => { tplQuery = e.target.value; tplRanked = null; renderTemplates(); });
$('#tplSong')?.addEventListener('click', () => tplMatchSong());
$('#tplRef')?.addEventListener('click', () => tplLikeVideo());
/** "Match my song": rank every template by how its pace suits a song from the phone (tempo + energy). */
async function tplMatchSong(file) {
  const f = file || (await pickFiles('audio', false))[0]; if (!f) return;
  const { media } = await importWithUi([f]); const song = media[0]; if (!song?.analysis) return toast('Could not read that song');
  const an = { ...song.analysis, duration: song.duration };
  tplRanked = { title: `Best for ${song.name.replace(/\.[^.]+$/, '')} (${Math.round(an.bpm || 0)} BPM)`, list: allTemplates().map((t) => ({ t, f: songFit(t, an) })).sort((a, b) => b.f - a.f).map((x) => x.t).slice(0, 24) };
  renderTemplates(); return tplRanked;
}
/** "Like a video": measure a reference video's cut rhythm and colour on the phone, rank templates by it
 *  and offer a new template that cuts the same way. */
async function tplLikeVideo(file) {
  const f = file || (await pickFiles('video', false))[0]; if (!f) return;
  busy('Studying the reference video', 0, 'cuts · pace · colour');
  try {
    const ref = await measureReference(f, (x) => busy('Studying the reference video', x, 'cuts · pace · colour'));
    if (!ref) { busy(false); return toast('That video is too short to read'); }
    const made = templateFromReference(ref, 120, `Like ${f.name.replace(/\.[^.]+$/, '').slice(0, 24)}`);
    tplRanked = { title: `Like ${f.name.slice(0, 28)}: ${ref.cutsPerMin} cuts/min`, list: [made, ...matchReference(allTemplates(), ref).slice(0, 20)] };
    myTemplates.push(made); localStorage.setItem('myTemplates', JSON.stringify(myTemplates));
    busy(false); renderTemplates(); toast(`🎬 ${ref.cuts} cuts found (${ref.avgShot}s per shot). New template "${made.name}" saved to For you.`, 6000);
    return { ref, made };
  } catch (e) { busy(false); toast(`Could not read that video: ${e.message}`); return null; }
}
async function measureReference(file, onProgress = () => {}) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const url = URL.createObjectURL(file); v.src = url;
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('cannot open')); });
    const dur = Math.min(v.duration || 0, 90), fps = 6, n = Math.floor(dur * fps); if (n < 8) return null;
    const c = document.createElement('canvas'); c.width = 48; c.height = 48; const ctx = c.getContext('2d', { willReadFrequently: true });
    let prev = null; const diffs = new Float32Array(n); let br = 0, sa = 0, wa = 0;
    for (let i = 0; i < n; i++) {
      v.currentTime = i / fps; await new Promise((r) => { v.onseeked = r; });
      ctx.drawImage(v, 0, 0, 48, 48); const d = ctx.getImageData(0, 0, 48, 48).data; const cur = new Float32Array(48 * 48);
      let fb = 0, fs = 0, fw = 0;
      for (let k = 0; k < 48 * 48; k++) { const r = d[k * 4] / 255, g = d[k * 4 + 1] / 255, b = d[k * 4 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); cur[k] = 0.299 * r + 0.587 * g + 0.114 * b; fb += cur[k]; fs += mx ? (mx - mn) / mx : 0; fw += r - b; }
      br += fb / 2304; sa += fs / 2304; wa += fw / 2304;
      if (prev) { let s = 0; for (let k = 0; k < cur.length; k++) s += Math.abs(cur[k] - prev[k]); diffs[i] = Math.min(1, (s / cur.length) * 4); }
      prev = cur; if (i % 6 === 0) onProgress(i / n);
    }
    return refFromSeries(diffs, fps, { bright: br / n, sat: sa / n, warm: wa / n, aspect: v.videoWidth > v.videoHeight * 1.2 ? '16:9' : '9:16' });
  } finally { URL.revokeObjectURL(url); }
}
function renderTemplates() {
  const q = $('#tplSearch'); if (q && q.value !== tplQuery) q.value = tplQuery;
  if (tplRanked) { $('#tplCats').replaceChildren(h('button', { class: 'chip on', onclick: () => { tplRanked = null; renderTemplates(); } }, `✕ ${tplRanked.title}`)); return $('#tplGrid').replaceChildren(...tplRanked.list.map((t) => tplCard(t, openTemplate))); }
  if (tplQuery.trim()) { const r = searchTemplates(allTemplates(), tplQuery); $('#tplCats').replaceChildren(h('span', { class: 'hint' }, r.length ? `${r.length} templates for "${tplQuery}"` : `Nothing for "${tplQuery}" yet: try fast, slow, lyrics, talking, dark, retro, long`)); return $('#tplGrid').replaceChildren(...r.map((t) => tplCard(t, openTemplate))); }
  $('#tplCats').replaceChildren(...CATEGORIES.map((c) => h('button', { class: `chip${c.id === tplCat ? ' on' : ''}`, onclick: () => { tplCat = c.id; renderTemplates(); } }, c.name)));
  if (tplCat === 'lab') return renderLab($('#tplGrid'));
  $('#tplGrid').replaceChildren(...allTemplates().filter((t) => t.cat.includes(tplCat)).map((t) => tplCard(t, openTemplate)));
}
function openTemplate(t, preMedia = null) {
  modal((b, close) => {
    const st = { len: t.maxLen || 0, aspect: t.aspect, hook: t.text?.text || '', lyrics: '', script: (t.script || []).map((s) => ({ ...s })) };
    const lens = [[0, 'Auto'], [15, '15s'], [30, '30s'], [60, '60s'], [9999, 'Full song']];
    const scriptBox = h('div', { class: 'script' }, ...st.script.map((s, i) => h('input', { value: s.t, oninput: (e) => (st.script[i].t = e.target.value) })));
    b.append(
      h('div', { class: 'tplHero', style: { background: `linear-gradient(135deg, ${t.color?.[1] || '#000'}, ${t.color?.[0] || '#e5383b'})` } }, h('b', {}, t.name)),
      h('p', {}, t.desc),
      h('small', { class: 'hint' }, `Cuts every ${t.beats} beat(s) · ${t.filter} look · transitions: ${t.tr.join(', ')}${t.music ? ` · music: ${t.music}` : ''}`),
      h('label', { class: 'lbl' }, 'Length'), h('div', { class: 'chips' }, ...lens.map(([v, n]) => h('button', { class: `chip${st.len === v ? ' on' : ''}`, onclick: (e) => { st.len = v; $$('.chip', e.target.parentNode).forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); } }, n))),
      h('label', { class: 'lbl' }, 'Format'), h('div', { class: 'chips' }, ...['9:16', '16:9', '1:1', '4:5'].map((a) => h('button', { class: `chip${st.aspect === a ? ' on' : ''}`, onclick: (e) => { st.aspect = a; $$('.chip', e.target.parentNode).forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); } }, a))),
      !t.format ? h('label', { class: 'lbl' }, 'Hook text (on the first frame)') : null, !t.format ? h('input', { value: st.hook, placeholder: 'e.g. NEW SINGLE OUT NOW', oninput: (e) => (st.hook = e.target.value) }) : null,
      st.script.length ? h('label', { class: 'lbl' }, 'Script (edit the lines: they appear on screen)') : null, st.script.length ? scriptBox : null,
      h('label', { class: 'lbl' }, 'Lyrics (optional, one line per bar)'), h('textarea', { rows: 3, placeholder: 'Paste lyrics here: each line lands on the next bar', oninput: (e) => (st.lyrics = e.target.value) }),
      h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: close }, 'Close'),
        h('button', { class: 'pill red', onclick: async () => { close(); await useTemplate({ ...t, script: st.script.length ? st.script : t.script, text: t.text ? { ...t.text, text: st.hook || t.text.text } : st.hook ? { style: 'hook', text: st.hook, at: 0, dur: 2.5 } : null }, st, preMedia); } }, preMedia ? 'Apply template' : 'Use template ›')));
  });
}
/**
 * Before a music-video edit: map where the song has singing (YAMNet) and sync every take to the song
 * (its own sound, else the mouth, else the movement). Results are saved on the media, so it runs once.
 * Never blocks the edit: if a step fails, the Director edits without it.
 */
async function prepareMusicVideo(media, song) {
  try {
    const { syncTakes, voiceMap } = await import('./sync-run.js');
    busy('Listening to the song', null, 'where the singing is (YAMNet, trained on AudioSet)'); await voiceMap(song).catch((e) => console.warn('voice map', e.message));
    const r = await syncTakes(media, song, (txt, f) => busy(txt, f, 'lip-sync: matching each take to the song'));
    for (const m of [...media.filter((x) => x.kind === 'video'), song]) await store.saveMedia(m);
    busy(false); if (r.tried) toast(`🎤 ${r.synced} of ${r.tried} take(s) synced to the song${r.synced ? ': lips stay on the words' : ''}`, 3500);
  } catch (e) { busy(false); console.warn('music video prep', e.message); }
}
async function useTemplate(t, st, preMedia) {
  let media = preMedia;
  if (!media) {
    media = (await pickClipsAndSong()).media; if (!media.length) return;
  }
  const song = media.find((m) => m.kind === 'audio') || null;
  if (song) await prepareMusicVideo(media, song);
  busy('Auto-Director is editing', null, `${t.name}: beats, best moments, effects, text`);
  await new Promise((r) => setTimeout(r, 30));
  try {
    const p = autoEdit({ template: t, media, song, targetLen: st.len === 9999 ? song?.duration : st.len || undefined, aspect: st.aspect, lyrics: st.lyrics ? st.lyrics.split('\n') : null, hook: t.format ? null : st.hook || undefined, name: t.name, ...(await editOpts(t)) });
    // the QA army checks the fresh edit straight away (text off faces, colour, spelling...), so the first preview is already clean
    const qa = localStorage.getItem('autoFix') !== 'off' ? await preflight(p).catch(() => null) : null;
    await store.saveProject(p); busy(false); openProject(p.id, p);
    toast(`${p.video.length} cuts on the beat · ${p.effects.length} effects · ${p.audio.filter((a) => a.kind === 'sfx').length} SFX${p.lookArcSummary ? ` · ${p.lookArcSummary.sections.length} looks` : ''}${p.retention ? ` · retention ${(await import('./retention.js')).retentionReport(p).score}/100` : ''}${t.grammar ? ` · ${(await import('./grammar.js')).grammarReport(p, layout(p)).variety * 3 | 0} shot sizes` : ''}${qa ? ` · QA ${qa.score}/100${qa.fixed.length ? `, ${qa.fixed.length} fixed` : ''}` : ''}`, 5000);
  } catch (e) { busy(false); toast(e.message, 5000); }
}
async function autoCutFlow() {
  const { media } = await pickClipsAndSong(); if (!media.length) return;
  modal((b, close) => { b.append(h('h3', {}, 'Pick a style'), h('div', { class: 'tplGrid small' }, ...allTemplates().map((t) => tplCard(t, (x) => { close(); openTemplate(x, media); })))); });
}
// One tap: drop footage + song. Step 1: short or long (and the shape). Step 2: the Director makes four
// different versions (different editors' styles); watch each one, keep the one you like (or all four).
const DIR_POOLS = {
  shortSong: ['cc-velocity', 'rt-loop', 'bd-metal-strobe', 'arc-cyber-drop', 'cc-bw-red', 'rt-lyric-hook', 'bd-glitch', 'cc-zoom-pop', 'bd-gold-lyrics', 'vf-wait-drop', 'ls-chorus-cut', 'bd-velocity'],
  longSong: ['lf-music-video', 'ds-performance', 'ds-narrative', 'ds-montage', 'ds-energy', 'ds-epic', 'ds-slowburn', 'ds-lyric', 'ds-vhs', 'ds-oner', 'ds-live'],
  shortNoSong: ['cc-photo-dump', 'vf-pov', 'cc-zoom-pop', 'bd-slideshow', 'bd-retro', 'cc-smooth-slowmo', 'vf-before-after'],
  longNoSong: ['lf-documentary', 'bd-youtube', 'lf-live-set', 'ds-vhs', 'cl-talk'],
};
function directorPool(fmtKind, hasSong, rec) {
  const ids = DIR_POOLS[`${fmtKind}${hasSong ? 'Song' : 'NoSong'}`]; const all = allTemplates();
  const recT = all.find((x) => x.id === rec); const recOk = recT && (fmtKind === 'long') === !!recT.cat?.includes('long');
  return [...new Set([...(recOk ? [rec] : []), ...ids])].map((id) => all.find((x) => x.id === id)).filter(Boolean);
}
async function directorFlow() {
  toast('AI Director: pick all your clips and photos from the gallery', 3000);
  const { media } = await pickClipsAndSong(); if (!media.length) return;
  directorStart(media);
}
function directorStart(media) {
  const song = media.find((m) => m.kind === 'audio'); const vis = media.filter((m) => m.kind !== 'audio');
  const footage = vis.reduce((a, m) => a + (m.kind === 'video' ? m.duration || 0 : 2.5), 0);
  const st = { fmt: song && song.duration > 90 ? 'long' : 'short', aspect: '9:16' };
  if (st.fmt === 'long') st.aspect = '16:9';
  modal((b, close) => {
    const shapes = h('div', { class: 'chips' });
    const drawShapes = () => shapes.replaceChildren(...(st.fmt === 'short' ? [['9:16', '9:16 Reels/TikTok/Shorts'], ['4:5', '4:5 Feed'], ['1:1', '1:1 Square']] : [['16:9', '16:9 YouTube'], ['9:16', '9:16 full-length vertical'], ['1:1', '1:1']]).map(([a, n]) => h('button', { class: `chip${st.aspect === a ? ' on' : ''}`, onclick: () => { st.aspect = a; drawShapes(); } }, n)));
    const card = (k, icon, title, sub) => h('button', { class: `fmtCard${st.fmt === k ? ' on' : ''}`, dataset: { fmt: k }, onclick: () => { st.fmt = k; st.aspect = k === 'short' ? '9:16' : '16:9'; $$('.fmtCard', b).forEach((x) => x.classList.toggle('on', x.dataset.fmt === k)); drawShapes(); } }, h('b', {}, `${icon} ${title}`), h('span', {}, sub));
    drawShapes();
    b.append(h('h3', {}, '🎬 AI Director'),
      h('p', { class: 'hint' }, `${vis.length} clip(s)/photo(s), ${fmt(footage)} of footage${song ? ` · song ${song.name} (${fmt(song.duration)}${song.analysis?.bpm ? `, ${song.analysis.bpm} BPM` : ''})` : ' · no song (the clips keep their own sound)'}`),
      h('div', { class: 'fmtRow' },
        card('short', '⚡', 'Short format', song ? 'The best 9-30 s of the song: hook in the first second, the drop, a loop ending. For Reels, TikTok, Shorts.' : 'A 10-30 s highlight with a hook, made to be replayed.'),
        card('long', '🎞', 'Long format', song ? 'The full song as a music video: verses, choruses, B-roll breaks, lyrics, a look per section.' : 'A longer edit with chapters, clean cuts and lower thirds.')),
      h('h4', {}, 'Shape'), shapes,
      h('p', { class: 'hint' }, 'The Director makes 4 versions in different editing styles. Watch each one and keep the one you like; every version stays fully editable.'),
      h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: close }, 'Cancel'), h('button', { class: 'pill red', id: 'dirGo', onclick: () => { close(); directorVersions(media, st); } }, 'Make 4 versions ›')));
  });
}
async function directorVersions(media, st, seed = 1, skip = []) {
  const song = media.find((m) => m.kind === 'audio') || null;
  if (song && seed === 1) await prepareMusicVideo(media, song);
  const tmp = newProject(); addMediaToProject(tmp, media); const rec = recommendTemplate(tmp).id;
  let pool = directorPool(st.fmt, !!song, rec).filter((t) => !skip.includes(t.id));
  if (pool.length < 4) pool = directorPool(st.fmt, !!song, rec); // ran out of new styles: start the list again with new seeds
  const vers = [];
  for (const t of pool) {
    if (vers.length >= 4) break;
    busy(`Director: version ${vers.length + 1} of 4`, vers.length / 4, t.name); await new Promise((r) => setTimeout(r, 20));
    try {
      const p = autoEdit({ template: t, media, song, targetLen: st.fmt === 'long' && song ? song.duration : undefined, aspect: st.aspect, name: t.name, seed: seed + vers.length, ...(await editOpts(t)) });
      const L = layout(p);
      const score = st.fmt === 'short' ? (await import('./retention.js')).retentionReport(p).score : Math.min(100, Math.round(60 + ((await import('./grammar.js')).grammarReport(p, L).variety || 0) * 13));
      vers.push({ t, p, score, dur: L.duration });
    } catch (e) { console.warn('director version', t.id, e.message); }
  }
  busy(false);
  if (!vers.length) return toast('The Director could not edit this footage: try adding more clips');
  const top = vers.reduce((a, v) => (v.score > a.score ? v : a), vers[0]);
  const best = vers.find((v) => v.t.id === rec) || top;
  directorPicker(media, st, vers, best, seed, [...skip, ...vers.map((v) => v.t.id)]);
}
function directorPicker(media, st, vers, best, seed, used) {
  let cur = best; const cv = h('canvas', { class: 'dirPrev' }); const [aw, ah] = st.aspect.split(':').map(Number);
  const W = aw >= ah ? 640 : Math.round(640 * (aw / ah)), Hh = aw >= ah ? Math.round(640 * (ah / aw)) : 640;
  const pl = new Player(cv, { getProject: () => cur.p, onTime: (t) => { const s = $('#dirTime'); if (s) s.textContent = `${fmt(t)} / ${fmt(cur.dur)}`; }, onState: (on) => { const x = $('#dirPlay'); if (x) x.textContent = on ? '❚❚' : '▶'; } });
  pl.setSize(W, Hh);
  // what makes each version different (scores often tie, so say "fastest / calmest / most effects / most text")
  const cpm = (v) => v.p.video.length / Math.max(0.1, v.dur / 60), tags = new Map(vers.map((v) => [v, []]));
  if (vers.length > 1) {
    const by = (f, name) => { const s2 = [...vers].sort((a, b) => f(b) - f(a)); if (f(s2[0]) > f(s2.at(-1))) tags.get(s2[0]).push(name); return s2; };
    const pace = by(cpm, '⚡ Fastest cuts'); if (cpm(pace.at(-1)) < cpm(pace[0])) tags.get(pace.at(-1)).push('🌙 Calmest');
    by((v) => v.p.effects.length, '✨ Most effects'); by((v) => v.p.text.length, '🔤 Most text'); by((v) => v.score, '🏆 Best score');
  }
  const tagOf = (v) => (tags.get(v) || []).slice(0, 2).join(' · ') || '⚖ Balanced';
  const stats = (v) => `${fmt(v.dur)} · ${v.p.video.length} cuts · ${v.p.effects.length} fx · ${v.p.text.length} texts · ${v.p.audio.filter((a) => a.kind === 'sfx').length} sfx`;
  const show = async (v) => { pl.pause(); cur = v; $$('.verCard').forEach((x) => x.classList.toggle('on', x.dataset.id === v.t.id)); const n = $('#dirName'); if (n) n.textContent = `${v.t.name}${v === best ? ' · ★ Director\'s pick' : ''}`; await pl.prepare(); pl.seek(Math.min(1.2, v.dur / 3)); };
  let closeM = () => {};
  const done = () => { pl.dispose(); closeM(); };
  const open = async (v, all = false) => {
    done();
    busy('QA bots are checking the edit', null, v.t.name);
    if (all) for (const o of vers) if (o !== v) { await preflight(o.p).catch(() => null); await store.saveProject(o.p); }
    if (localStorage.getItem('autoFix') !== 'off') await preflight(v.p).catch(() => null);
    await store.saveProject(v.p); busy(false); openProject(v.p.id, v.p);
    toast(`${v.t.name}: ${stats(v)}${all ? ' · the other versions are in Drafts' : ''}`, 5000);
  };
  closeM = modal((b) => {
    b.classList.add('wideModal');
    b.append(h('h3', {}, `🎬 ${vers.length} versions · ${st.fmt === 'short' ? 'Short' : 'Long'} ${st.aspect}`),
      h('div', { class: 'dirStage' }, cv),
      h('div', { class: 'row' }, h('button', { class: 'icon', id: 'dirPlay', onclick: () => pl.toggle() }, '▶'), h('b', { id: 'dirName' }), h('span', { class: 'grow' }), h('span', { class: 'hint', id: 'dirTime' })),
      h('div', { class: 'verRow' }, ...vers.map((v) => h('button', { class: 'verCard', dataset: { id: v.t.id }, onclick: () => show(v) },
        h('b', {}, `${v === best ? '★ ' : ''}${v.t.name}`), h('span', { class: 'hint' }, v.t.desc || ''), h('span', { class: 'vstat' }, stats(v)), h('span', { class: 'vscore' }, `${tagOf(v)} · ${st.fmt === 'short' ? 'Retention' : 'Craft'} ${v.score}/100`)))),
      h('div', { class: 'row end wrap stickyGo' },
        h('button', { class: 'pill ghost', onclick: done }, 'Cancel'),
        h('button', { class: 'pill ghost', id: 'dirMore', onclick: () => { done(); directorVersions(media, st, seed + 4, used); } }, '↻ 4 more ideas'),
        h('button', { class: 'pill ghost', id: 'dirAll', onclick: () => open(cur, true) }, 'Keep all'),
        h('button', { class: 'pill red', id: 'dirUse', onclick: () => open(cur) }, 'Use this version ›')));
  });
  $('#modal').onclick = (e) => { if (e.target === $('#modal')) done(); };
  show(cur);
}
// ---------- CLIPPER: one long video -> the best shorts ----------
async function clipperFlow() {
  toast('Clipper: pick one long video (talk, live set, vlog)', 3000);
  const { media } = await importWithUi(await pickFiles('visual', false)); const m = media.find((x) => x.kind === 'video');
  if (!m) { if (media.length) toast('Clipper needs a video, not a photo'); return; }
  const st = { len: 30, count: 5 };
  const chips = (arr, key) => h('div', { class: 'chips' }, ...arr.map(([v, n]) => h('button', { class: `chip${st[key] === v ? ' on' : ''}`, onclick: (e) => { st[key] = v; $$('.chip', e.target.parentNode).forEach((x) => x.classList.remove('on')); e.target.classList.add('on'); } }, n)));
  modal((b, close) => b.append(h('h3', {}, `✂ Clipper · ${m.name} (${fmt(m.duration)})`),
    h('p', { class: 'hint' }, 'Finds the strongest moments (loud, talking or singing, movement, faces), starts and ends each on a pause, and makes it a vertical short with its own sound. Faces stay in frame.'),
    h('h4', {}, 'Length'), chips([[15, '15 s'], [30, '30 s'], [60, '60 s']], 'len'), h('h4', {}, 'How many'), chips([[3, '3'], [5, '5'], [10, '10']], 'count'),
    h('button', { class: 'pill red wide', onclick: () => { close(); runClipper(m, st); } }, 'Find the best moments')));
}
function clipProject(m, c, i) {
  const p = newProject({ name: `${m.name.replace(/\.\w+$/, '')} · short ${i + 1}`, aspect: '9:16', template: 'cl-talk' });
  p.media[m.id] = m; p.filter = { id: 'clean', amt: 0.6 };
  p.video.push({ id: uid('c'), media: m.id, kind: 'video', in: c.start, out: c.end, speed: 1, ramp: 'none', vol: 1, fit: 'cover', scale: 1, x: 0, y: 0, rot: 0, zoom: 'push', filter: { id: 'inherit', amt: 1 }, adj: {}, fx: {}, anim: { in: 'none', out: 'none' }, transition: { name: 'cut', dur: 0 } });
  p.text.push({ id: uid('t'), text: 'Wait for it', style: 'hook', start: 0, end: Math.min(2.2, c.end - c.start), x: 0.5, y: 0.2, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' } });
  p.caption = `${c.why ? `(${c.why}) ` : ''}${fmt(c.start)}-${fmt(c.end)} of ${m.name}`;
  return p;
}
async function runClipper(m, st) {
  let clips;
  try { const { clipVideo } = await import('./tools-run.js'); busy('Clipper', 0, 'Listening'); clips = await clipVideo(m, { ...st, onStep: (t, f) => busy('Clipper', f, t) }); }
  catch (e) { busy(false); return toast(e.message, 6000); }
  if (!clips.length) { busy(false); return toast('No usable moment found in this video'); }
  const projects = [];
  for (const [i, c] of clips.entries()) {
    busy('Clipper', i / clips.length, `Making short ${i + 1} of ${clips.length}`);
    const p = clipProject(m, c, i); if (localStorage.getItem('autoFix') !== 'off') await preflight(p).catch(() => null);
    await store.saveProject(p); projects.push([p, c]);
  }
  busy(false); renderHome();
  modal((b, close) => b.append(h('h3', {}, `${projects.length} shorts saved in Drafts`), h('p', { class: 'hint' }, 'Best first. Tap one to open it; change the hook text, add a song or a template like any project.'),
    ...projects.map(([p, c], i) => h('button', { class: 'menuBtn', onclick: () => { close(); openProject(p.id, p); } }, `${i + 1}. ${fmt(c.start)}–${fmt(c.end)} · ${c.why}`))));
}

// ---------- LYRIC STUDIO: song + lyrics -> lyric video, with your clips and/or free footage ----------
async function lyricStudioFlow() {
  const st = { aspect: '9:16', footage: 'both' };
  const ta = h('textarea', { rows: 7, placeholder: 'Paste the lyrics: one line per line on screen' });
  const chips = (arr, key) => h('div', { class: 'chips' }, ...arr.map(([v, n]) => h('button', { class: `chip${st[key] === v ? ' on' : ''}`, onclick: (e) => { st[key] = v; $$('.chip', e.target.parentNode).forEach((x) => x.classList.remove('on')); e.target.classList.add('on'); } }, n)));
  const go2 = await new Promise((res) => modal((b, close) => b.append(h('h3', {}, '✎ Lyric Studio'), h('p', { class: 'hint' }, 'Makes a lyric video: lines on the beat (then fine-tune by tapping along), footage cut to the song.'), ta,
    h('h4', {}, 'Format'), chips([['9:16', '9:16 Reels/TikTok'], ['16:9', '16:9 YouTube'], ['1:1', '1:1']], 'aspect'),
    h('h4', {}, 'Footage'), chips([['mine', 'My clips'], ['free', 'Free footage'], ['both', 'Both']], 'footage'),
    h('p', { class: 'hint' }, 'Free footage comes from Wikimedia Commons, Openverse and the Internet Archive (CC / public domain, credited in the caption). Add free Pexels or Pixabay keys in Settings for more.'),
    h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: () => { close(); res(false); } }, 'Cancel'), h('button', { class: 'pill red', onclick: () => { close(); res(true); } }, 'Next: pick the song')))));
  if (!go2) return;
  const lyrics = ta.value.split('\n').map((l) => l.trim()).filter(Boolean);
  const song = (await pickSong('Pick the song for the lyric video', false)).media[0]; if (!song) return;
  const media = [song];
  if (st.footage !== 'free') { const r = await importWithUi(await pickFiles('visual', true)); media.push(...r.media); }
  if (st.footage !== 'mine') {
    const got = await autoFootage(lyrics.length ? lyrics : [song.name.replace(/\.\w+$/, '')], st.footage === 'free' ? 8 : 4);
    media.push(...got.media);
    if (!got.media.length && media.length === 1) return toast(`No footage: ${got.error || 'nothing found'}. Pick your own clips instead.`, 6000);
  }
  if (media.length === 1) return toast('Add at least one clip or photo');
  const t = allTemplates().find((x) => x.id === (st.aspect === '16:9' ? 'bd-signature' : 'cc-lyric-type'));
  await useTemplate(t, { len: 9999, aspect: st.aspect, hook: '', lyrics: lyrics.join('\n') }, media);
  if (P) { const credits = media.filter((m) => m.credit).map((m) => m.credit); if (credits.length) { P.caption = `${P.caption ? `${P.caption}\n\n` : ''}Footage: ${credits.join('; ')}`; await store.saveProject(P); }
    toast('Lyric video ready. Lyrics panel: tap along to the song to time every line exactly.', 5000); }
}
// search free banks for the lyric's words and import the best few (videos first)
async function autoFootage(lines, want) {
  const { lyricKeywords } = await import('./stock.js'); const { findFootage, downloadFootage } = await import('./tools-run.js');
  const words = lyricKeywords(lines, 4); const picked = []; let error = '';
  busy('Free footage', 0, `Searching: ${words.join(', ')}`);
  for (const w of words.length ? words : ['night city']) {
    try { const r = await findFootage(w, ['video', 'image']); if (r.errors.length && !r.results.length) error = r.errors[0]; picked.push(...r.results.filter((x) => !picked.some((p) => p.url === x.url)).slice(0, Math.ceil(want / Math.max(1, words.length)) + 1)); }
    catch (e) { error = e.message; }
  }
  const files = [], credits = [];
  for (const [i, r] of picked.slice(0, want).entries()) { try { busy('Free footage', i / want, `Downloading ${i + 1} of ${Math.min(want, picked.length)}: ${r.title || r.source}`); files.push(await downloadFootage(r)); credits.push(r); } catch (e) { error = e.message; } }
  busy(false);
  const out = await importWithUi(files);
  out.media.forEach((m, i) => { const r = credits[files.findIndex((f) => f.name === m.name)] || credits[i]; if (r) { m.credit = `${r.title ? `"${r.title}" ` : ''}by ${r.creator} (${r.licence}) via ${r.source}`; m.role = 'broll'; } });
  for (const m of out.media) await store.saveMedia(m);
  return { media: out.media, error };
}
// pick footage by hand from the free banks (editor + Lyric Studio)
async function stockPanel(q0 = '') {
  const { findFootage, downloadFootage } = await import('./tools-run.js'); const { credit } = await import('./stock.js');
  const q = h('input', { value: q0, placeholder: 'e.g. storm, city night, fire, church' }); const out = h('div', { class: 'libGrid' });
  const run = async () => { out.replaceChildren(h('p', { class: 'hint' }, 'Searching…'));
    const r = await findFootage(q.value.trim() || 'night', ['video', 'image']).catch((e) => ({ results: [], errors: [e.message] }));
    out.replaceChildren(...(r.results.length ? r.results.slice(0, 30).map((x) => h('button', { class: 'lib', title: credit(x), style: x.thumb ? { backgroundImage: `url(${x.thumb})` } : {}, onclick: async () => {
      try { busy('Free footage', null, `Downloading ${x.title || x.source}`); const f = await downloadFootage(x); busy(false); const { media } = await importWithUi([f]); if (!media.length) return;
        media[0].credit = credit(x); media[0].role = 'broll'; await store.saveMedia(media[0]);
        before(); addMediaToProject(P, media, P.video.length ? clipIndexAtPlayhead() + 1 : 0); P.caption = `${P.caption || ''}${P.caption ? '\n' : ''}Footage: ${media[0].credit}`; commit('Free footage added (credit in the caption)'); }
      catch (e) { busy(false); toast(`Could not download: ${e.message}`, 5000); } } }, h('span', {}, `${x.kind === 'video' ? '▶' : '📷'} ${x.source}`))) : [h('p', { class: 'hint' }, r.errors.length ? `No results (${r.errors[0]}). Check the internet connection.` : 'Nothing found; try other words.')]));
  };
  sheet('Free footage', h('div', { class: 'row' }, q, h('button', { class: 'pill red', onclick: run }, 'Search')), out, h('p', { class: 'hint' }, 'CC and public-domain footage from Wikimedia Commons, Openverse, the Internet Archive (and Pexels/Pixabay with your free key). Every item is credited in the project caption.'));
  if (q0) run();
}
// tap along to the song: each tap starts the next lyric line
function tapToTime(lines) {
  if (!lines.length) return toast('Write the lyrics first');
  const marks = []; let i = 0; editorPlayer.pause(); editorPlayer.seek(0);
  const label = h('b', {}, `Next: ${lines[0]}`), btn = h('button', { class: 'tapBig' }, 'TAP when this line starts');
  const close = modal((b) => b.append(h('h3', {}, 'Tap to time'), h('p', { class: 'hint' }, 'The song plays. Tap each time the next line starts; tap once more when the last line ends.'), label, btn,
    h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: () => { editorPlayer.pause(); close(); } }, 'Cancel'))));
  btn.onclick = () => {
    const t = editorPlayer.t; if (i > 0 && marks[i - 1]) marks[i - 1][1] = t;
    if (i < lines.length) { marks.push([t, t + 3]); i++; label.textContent = i < lines.length ? `Next: ${lines[i]}` : 'Tap when the last line ends'; btn.textContent = i < lines.length ? 'TAP: next line' : 'TAP: end'; return; }
    editorPlayer.pause(); close(); before(); placeLyricsTimed(P, lines, marks, P.text.find(isLyric)?.style || 'lyric'); commit(`${lines.length} lines timed by hand`);
  };
  editorPlayer.play();
}

async function libraryPicker() {
  // sound effects belong to the Sounds bank, not the clip/photo/song library (they were "undefined.ogg" tiles)
  const all = (await store.listMedia()).filter((m) => !m.isSfx && m.kind !== 'lut'); const sel = new Set();
  modal((b, close) => {
    const grid = h('div', { class: 'libGrid' }, ...all.map((m) => h('button', { class: 'lib', style: m.thumbs?.[0] ? { backgroundImage: `url(${m.thumbs[0]})` } : {}, onclick: (e) => { sel.has(m.id) ? sel.delete(m.id) : sel.add(m.id); e.currentTarget.classList.toggle('on'); } }, h('span', {}, m.kind === 'audio' ? '♫ ' + m.name : m.kind === 'video' ? fmt(m.duration) : '📷'))));
    b.append(h('h3', {}, `Library (${all.length})`), all.length ? grid : h('p', { class: 'hint' }, 'Nothing imported yet.'),
      h('div', { class: 'row end' },
        h('button', { class: 'pill ghost', onclick: async () => { const r = await importWithUi(await pickFiles('visual')); close(); if (r.media.length) libraryPicker(); } }, '＋ Import'),
        h('button', { class: 'pill ghost danger', onclick: async () => { if (!sel.size || !(await confirmBox(`Delete ${sel.size} item(s) from the library? Drafts using them will miss them.`, 'Delete'))) return; for (const id of sel) { await deleteBlob(id); await store.deleteMedia(id); } close(); libraryPicker(); } }, 'Delete'),
        h('button', { class: 'pill red', onclick: async () => { const media = all.filter((m) => sel.has(m.id)); if (!media.length) return; close(); const p = newProject({ name: draftName('Library edit') }); addMediaToProject(p, media); await store.saveProject(p); openProject(p.id, p); } }, 'New project')));
  });
}

// ---------- SOUNDS ----------
let sndCat = 'All';
function renderSounds(list, cats, onAdd = null) {
  const groups = ['All', ...(dvSfx.length ? ['DaVinci packs'] : []), ...SFX_CATS, 'My packs', 'My music', ...(pcSfx.length ? ['PC library'] : [])];
  cats.replaceChildren(...groups.map((c) => h('button', { class: `chip${c === sndCat ? ' on' : ''}`, onclick: () => { sndCat = c; renderSounds(list, cats, onAdd); } }, c)));
  const rows = [];
  const row = (name, sub, play, add) => h('div', { class: 'snd' }, h('button', { class: 'icon', onclick: play }, '▶'), h('div', {}, h('b', {}, name), h('small', {}, sub)), add ? h('button', { class: 'pill', onclick: add }, '＋ Use') : null);
  const player = editorPlayer || bgPlayer();
  if (sndCat === 'My packs') {
    store.listMedia().then((all) => { for (const m of all.filter((x) => x.isSfx)) list.append(row(m.name, `${m.category} · ${m.pack} · ${fmt(m.duration)}`, () => player.audition(m.id, m.id), onAdd && (() => onAdd({ kind: 'sfx-media', media: m })))); });
    rows.push(h('button', { class: 'pill wide', onclick: async () => { await importPackFlow(); renderSounds(list, cats, onAdd); } }, '＋ Import a sound pack (.zip / .wav) from the phone or Drive app'));
  }
  if (sndCat === 'DaVinci packs') {
    const packs = [...new Set(dvSfx.map((x) => x.pack))]; const st = renderSounds.dv ||= { pack: '', q: '', n: 120 };
    const q = st.q.toLowerCase(); const hits = dvSfx.filter((x) => (!st.pack || x.pack === st.pack) && (!q || `${x.name} ${x.category} ${x.src}`.toLowerCase().includes(q)));
    const search = h('input', { class: 'sndSearch', type: 'search', placeholder: `Search ${dvSfx.length} sounds (whoosh, riser, impact, glitch...)`, value: st.q, onchange: (e) => { st.q = e.target.value; st.n = 120; renderSounds(list, cats, onAdd); } });
    rows.push(search, h('div', { class: 'chips' }, ...[['', `All (${dvSfx.length})`], ...packs.map((k) => [k, `${k} (${dvSfx.filter((x) => x.pack === k).length})`])].map(([k, n]) => h('button', { class: `chip${st.pack === k ? ' on' : ''}`, onclick: () => { st.pack = k; st.n = 120; renderSounds(list, cats, onAdd); } }, n))));
    const audition = async (x) => { try { const { dvSoundFile } = await import('./dvpacks.js'); const u = URL.createObjectURL(await dvSoundFile(x)); renderSounds.au?.pause(); renderSounds.au = new Audio(u); renderSounds.au.play(); } catch (e) { toast(e.message); } };
    for (const x of hits.slice(0, st.n)) rows.push(row(x.name, `${x.category} · ${x.pack}`, () => audition(x), onAdd && (async () => { busy('Adding sound', null, x.name); try { const m = await dvSfxMedia(x); onAdd({ kind: 'sfx-media', media: m }); } finally { busy(false); } })));
    if (hits.length > st.n) rows.push(h('button', { class: 'pill wide', onclick: () => { st.n += 200; renderSounds(list, cats, onAdd); } }, `Show more (${hits.length - st.n} left)`));
    if (!hits.length) rows.push(h('p', { class: 'hint' }, 'No sound matches that search'));
  }
  if (sndCat !== 'My music' && sndCat !== 'PC library' && sndCat !== 'My packs' && sndCat !== 'DaVinci packs') for (const s of SFX_LIST.filter((x) => sndCat === 'All' || x.cat === sndCat)) rows.push(row(s.name, `${s.cat} · ${s.dur}s · built-in`, () => player.audition(s.id), onAdd && (() => onAdd({ kind: 'sfx', sfx: s.id, dur: s.dur }))));
  if (sndCat === 'My music' || sndCat === 'All') {
    store.listMedia().then((all) => { for (const m of all.filter((x) => x.kind === 'audio' && !x.isSfx)) list.append(row(m.name, `${fmt(m.duration)} · ${m.analysis?.bpm ? `${m.analysis.bpm} BPM` : ''}`, () => player.audition(m.id, m.id), onAdd && (() => onAdd({ kind: 'music', media: m })))); });
    rows.push(h('button', { class: 'pill wide', onclick: async () => { await importWithUi(await pickFiles('audio', true)); renderSounds(list, cats, onAdd); } }, '＋ Import music / voice / sound pack from phone'));
  }
  if (sndCat === 'PC library') for (const s of pcSfx.slice(0, 400)) rows.push(row(s.name, `${s.category} · ${s.pack}`, async () => { const m = await pcSfxMedia(s); player.audition(m.id, m.id); }, onAdd && (async () => { const m = await pcSfxMedia(s); onAdd({ kind: 'sfx-media', media: m }); })));
  list.replaceChildren(...rows);
}
let _bg = null;
function bgPlayer() { if (!_bg) { const c = document.createElement('canvas'); _bg = new Player(c, { getProject: () => newProject() }); } return _bg; }

// ---------- PC worker link (optional) ----------
// "PC Pro" lives in Settings until a PC is connected (a phone alone should not see a tab that only errors) (v9)
/** Home header follows the brand kit: BD316 logo, the artist's own logo, or their name (v9). */
function applyHomeBrand() {
  const img = document.querySelector('.hlogo'); if (!img) return; const b = getBrand();
  let nm = document.querySelector('.hbrandName'); if (!nm) { nm = h('b', { class: 'hbrandName' }); img.after(nm); }
  if (b.mode === 'bd316') { img.hidden = false; img.src = 'brand/logo-white.png'; img.alt = 'Bleeding Debts 316'; nm.hidden = true; }
  else if (b.logo) { img.hidden = false; img.src = b.logo; img.alt = b.name || 'Logo'; nm.hidden = true; }
  else { img.hidden = true; nm.hidden = false; nm.textContent = b.name || 'Studio'; }
}
setTimeout(applyHomeBrand, 0);
const showPcTab = () => { const b = document.querySelector('[data-nav="pc"]'); if (b) b.hidden = !localStorage.getItem('srv'); };
setTimeout(showPcTab, 0);
const pc = { base: localStorage.getItem('srv') || (location.protocol.startsWith('http') && !window.Capacitor?.isNativePlatform?.() ? location.origin : ''), tok: localStorage.getItem('tok') || '' };
async function pcApi(p, raw = false) { if (!pc.base) throw new Error('PC not set'); const r = await fetch(`${pc.base}${p}`, { headers: { authorization: `Bearer ${pc.tok}` } }); if (!r.ok) throw new Error(`PC: HTTP ${r.status}`); return raw ? r : r.json(); }
async function pcSync(quiet = true) {
  if (!pc.tok) { if (!quiet) toast('Enter the token the PC printed'); return; }
  try {
    const a = await pcApi('/api/assets');
    pcSfx = (a.sfx || []).filter((s) => !s.builtin);
    pcLuts = [...pcLuts.filter((l) => l.text), ...(a.luts || []).filter((l) => !l.builtin).map((l) => ({ id: `pc-${l.id}`, pcId: l.id, name: l.name, pack: l.pack }))];
    pcFormats = await pcApi('/api/formats').catch(() => []);
    if (!quiet) toast(`PC library: ${pcLuts.length} LUTs, ${pcSfx.length} sounds, ${pcFormats.length} viral formats`);
  } catch (e) { if (!quiet) toast(`PC not reachable: ${e.message}`); }
}
const pcSfxCache = new Map();
async function pcSfxMedia(s) {
  if (pcSfxCache.has(s.id)) return pcSfxCache.get(s.id);
  const r = await pcApi(`/api/sfx/${s.id}/audio`, true); const f = new File([await r.blob()], `${s.name}.wav`, { type: r.headers.get('content-type') || 'audio/wav' });
  const { media } = await importFiles([Object.assign(f, { category: s.category, pack: s.pack })], undefined, { sfx: true }); const m = media[0]; await store.saveMedia(m); pcSfxCache.set(s.id, m); return m;
}
async function lutData(l) {
  if (l.dv !== undefined) { const { dvLutData } = await import('./dvpacks.js'); return dvLutData(l.dv); }
  if (l.text) { const { parseCube } = await import('./filters.js'); return parseCube(l.text); }
  const r = await pcApi(`/api/luts/${l.pcId}/data`, true); const size = +r.headers.get('x-lut-size'); const rgb = new Uint8Array(await r.arrayBuffer());
  const d = new Uint8Array(size ** 3 * 4); for (let i = 0, j = 0; i < size ** 3; i++) { d[j++] = rgb[i * 3]; d[j++] = rgb[i * 3 + 1]; d[j++] = rgb[i * 3 + 2]; d[j++] = 255; }
  return { size, data: d };
}

// ---------- SETTINGS ----------
/** Brand kit editor: BD316 defaults, your own artist (name, link, hashtags, logo) or no brand at all. */
function brandKitUI() {
  const B = getBrand(); const box = h('div', { class: 'brandKit' });
  const save = (b) => { setBrand(b); brandLogoImg = null; applyHomeBrand(); toast(b.mode === 'none' ? 'No brand: no logo, no link line' : b.mode === 'bd316' ? 'Brand: Bleeding Debts 316' : `Brand: ${b.name || 'your artist'}`); renderSettings(); };
  const raw = (() => { try { return JSON.parse(localStorage.getItem('brandKit') || 'null') || {}; } catch (e) { void e; return {}; } })();
  box.append(h('div', { class: 'chips', id: 'brandMode' }, ...[['bd316', '🩸 Bleeding Debts 316'], ['custom', '🎤 My own artist'], ['none', '⚪ No brand']].map(([k, n]) => h('button', { class: `chip${B.mode === k ? ' on' : ''}`, dataset: { mode: k }, onclick: () => save({ ...raw, mode: k }) }, n))));
  if (B.mode === 'custom') {
    const f = (id, label, val, ph) => [h('label', { class: 'lbl' }, label), h('input', { id, value: val || '', placeholder: ph })];
    const logoPrev = h('img', { class: 'brandLogoPrev', src: raw.logo || '', alt: '', hidden: !raw.logo });
    box.append(...f('bkName', 'Artist / brand name', raw.name, 'e.g. Ana Pop'), ...f('bkSite', 'Link line (site, Spotify, link in bio)', raw.site, 'e.g. anapop.com'), ...f('bkTags', 'Hashtags', (raw.tags || []).join(' '), '#newmusic #pop'), ...f('bkAbout', 'One line about the artist (AI writers use it)', raw.about, 'e.g. indie pop singer from Cluj'),
      h('div', { class: 'row' }, logoPrev, h('button', { class: 'pill ghost', onclick: async () => { const [file] = await pickFiles('image', false); if (!file) return; const url = await shrinkLogo(file); logoPrev.src = url; logoPrev.hidden = false; raw.logo = url; } }, '＋ Logo image (PNG with transparency)'), h('button', { class: 'pill ghost', onclick: () => { raw.logo = ''; logoPrev.hidden = true; } }, 'No logo')),
      h('button', { class: 'pill red', id: 'bkSave', onclick: () => save({ mode: 'custom', name: $('#bkName').value, site: $('#bkSite').value, tags: cleanTags($('#bkTags').value), about: $('#bkAbout').value, logo: raw.logo || '' }) }, 'Save brand'));
  } else box.append(h('p', { class: 'hint' }, B.mode === 'none' ? 'Neutral: templates use no band names, no logo and no link line.' : 'Templates, hooks, captions, QA bots and the logo use Bleeding Debts 316.'));
  return box;
}
async function shrinkLogo(file) { const img = await createImageBitmap(file); const k = Math.min(1, 512 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }
async function renderSettings() {
  const info = await storageInfo();
  const body = $('#settingsBody');
  body.replaceChildren(
    h('h3', {}, 'PC worker (optional)'),
    h('p', { class: 'hint' }, 'Everything works on the phone alone. Connect the PC for your Drive LUT/SFX packs, viral formats, 4K AI renders (stems, Whisper lyrics) and posting.'),
    h('label', { class: 'lbl' }, 'Address'), h('input', { id: 'sSrv', value: pc.base, placeholder: 'http://192.168.1.20:8316' }),
    h('label', { class: 'lbl' }, 'Token'), h('input', { id: 'sTok', value: pc.tok, placeholder: 'printed by the PC' }),
    h('div', { class: 'row' }, h('button', { class: 'pill red', onclick: async () => { pc.base = $('#sSrv').value.trim().replace(/\/$/, ''); pc.tok = $('#sTok').value.trim(); setTimeout(showPcTab, 0); localStorage.setItem('srv', pc.base); localStorage.setItem('tok', pc.tok); await pcSync(false); } }, 'Connect + sync library'), h('button', { class: 'pill ghost', onclick: () => go('pc') }, 'Open PC Pro AI')),
    h('h3', {}, 'Brand kit (who the videos are for)'),
    brandKitUI(),
    h('label', { class: 'lbl' }, h('input', { type: 'checkbox', id: 'logoDefault', checked: localStorage.getItem('logoDefault') !== 'off', onchange: (e) => localStorage.setItem('logoDefault', e.target.checked ? 'on' : 'off') }), ' Put the logo on new videos (each video can still switch it: Stickers → Logo on/off)'),
    h('label', { class: 'lbl' }, 'Logo corner'), h('div', { class: 'chips' }, ...[['', 'Auto'], ['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']].map(([k, n]) => h('button', { class: `chip${(localStorage.getItem('logoCorner') || '') === k ? ' on' : ''}`, onclick: () => { if (k) localStorage.setItem('logoCorner', k); else localStorage.removeItem('logoCorner'); renderSettings(); } }, n))),
    h('label', { class: 'lbl' }, 'Look Arc on auto-edits'), h('div', { class: 'chips' }, ...[['template', 'As the template says'], ...Object.entries(ARCS).map(([k, a]) => [k, a.name]), ['off', 'Off']].map(([k, n]) => h('button', { class: `chip${(localStorage.getItem('lookArcDefault') || 'template') === k ? ' on' : ''}`, onclick: () => { localStorage.setItem('lookArcDefault', k); renderSettings(); } }, n))),
    h('label', { class: 'lbl' }, 'SFX Director on templates without it'), h('div', { class: 'chips' }, ...[['', 'Off'], ['subtle', 'Subtle'], ['normal', 'Normal'], ['heavy', 'Heavy']].map(([k, n]) => h('button', { class: `chip${(localStorage.getItem('sfxArcDefault') || '') === k ? ' on' : ''}`, onclick: () => { if (k) localStorage.setItem('sfxArcDefault', k); else localStorage.removeItem('sfxArcDefault'); renderSettings(); } }, n))),
    h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: localStorage.getItem('retentionDefault') !== 'off', onchange: (e) => localStorage.setItem('retentionDefault', e.target.checked ? 'on' : 'off') }), ' Retention engine on shorts: hook by 1 s, something new every ~3 s, open loop → payoff on the drop, seamless replay loop'),
    h('h3', {}, 'Your packs on this phone'),
    h('p', { class: 'hint' }, `${pcLuts.filter((l) => l.text).length} LUTs · ${packTitles.length} DaVinci titles · sounds in Audio → My packs. Open the Drive app's files from here: "All LUT Packs", "Plugin Titles.zip", "All Sound Effects".`),
    h('div', { class: 'row wrap' }, h('button', { class: 'pill', onclick: async () => { await importPackFlow(); renderSettings(); } }, '＋ Import pack (.zip / .drfx / .cube / .setting / .wav)'),
      h('button', { class: 'pill ghost', onclick: async () => { if (!(await confirmBox('Remove the imported LUTs and titles from the app? (Sounds stay in the media library.)', 'Remove'))) return; await store.setKV('packLuts', []); await store.setKV('proTitles', []); pcLuts = pcLuts.filter((l) => !l.text || l.pack === 'My LUTs'); packTitles = []; renderSettings(); } }, 'Remove imported packs')),
    h('h3', {}, 'Google Drive'),
    h('p', { class: 'hint' }, 'Private files: "Browse Drive" uses Android\'s picker (☰ → Drive), no key needed. Shared folder links: a free Google API key with "Google Drive API" enabled (console.cloud.google.com → APIs → Credentials). The key stays on this phone.'),
    h('label', { class: 'lbl' }, 'Drive API key'), h('input', { id: 'sDrive', type: 'password', value: localStorage.getItem('driveKey') || '' }),
    h('div', { class: 'row wrap' }, h('button', { class: 'pill', onclick: () => { const v = $('#sDrive').value.trim(); if (v) localStorage.setItem('driveKey', v); else localStorage.removeItem('driveKey'); toast(v ? 'Drive key saved' : 'Drive key removed'); } }, 'Save Drive key'), h('button', { class: 'pill ghost', onclick: () => driveFlow() }, '☁ Import from Drive')),
    h('h3', {}, 'QA army'),
    h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: localStorage.getItem('autoFix') !== 'off', onchange: (e) => localStorage.setItem('autoFix', e.target.checked ? 'on' : 'off') }), ' Auto-fix colour, spelling, grammar and edit mistakes before every export (Undo reverts it)'),
    h('h3', {}, 'Online AI (optional)'),
    h('p', { class: 'hint' }, 'The AI team works offline. With internet, it can also use any OpenAI-compatible service you choose (your own key stays on this phone). Leave empty to use the PC (Ollama) or offline rules.'),
    h('label', { class: 'lbl' }, 'Endpoint URL'), h('input', { id: 'sLlm', value: localStorage.getItem('llmUrl') || '', placeholder: 'https://api.groq.com/openai/v1' }),
    h('label', { class: 'lbl' }, 'API key'), h('input', { id: 'sLlmKey', type: 'password', value: localStorage.getItem('llmKey') || '' }),
    h('label', { class: 'lbl' }, 'Model'), h('input', { id: 'sLlmModel', value: localStorage.getItem('llmModel') || '', placeholder: 'llama-3.3-70b-versatile' }),
    h('button', { class: 'pill', onclick: () => { for (const [k, id] of [['llmUrl', 'sLlm'], ['llmKey', 'sLlmKey'], ['llmModel', 'sLlmModel']]) { const v = $('#' + id).value.trim(); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } toast(`AI team uses: ${llmLabel(pc)}`); } }, 'Save AI settings'),
    h('h3', {}, 'Free footage (optional keys)'),
    h('p', { class: 'hint' }, 'Wikimedia Commons, Openverse and the Internet Archive work without a key. Free keys from pexels.com/api and pixabay.com/api/docs add their video libraries; the keys stay on this phone.'),
    h('label', { class: 'lbl' }, 'Pexels key'), h('input', { id: 'sPexels', type: 'password', value: localStorage.getItem('pexelsKey') || '' }),
    h('label', { class: 'lbl' }, 'Pixabay key'), h('input', { id: 'sPixabay', type: 'password', value: localStorage.getItem('pixabayKey') || '' }),
    h('button', { class: 'pill', onclick: () => { for (const [k, id] of [['pexelsKey', 'sPexels'], ['pixabayKey', 'sPixabay']]) { const v = $('#' + id).value.trim(); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } toast('Footage keys saved'); } }, 'Save footage keys'),
    h('h3', {}, 'Storage'), h('p', { class: 'hint' }, info ? `${(info.used / 1e9).toFixed(2)} GB used of ${(info.quota / 1e9).toFixed(0)} GB available to the app` : 'Unknown'),
    h('button', { class: 'pill ghost', onclick: () => libraryPicker() }, 'Manage media library'),
    h('h3', {}, 'About'), h('p', { class: 'hint' }, `BD316 Studio ${VERSION}. Built on open source: Mediabunny (MPL-2.0), gl-transitions (MIT, 482 transitions), MediaPipe (Apache-2.0), miniPaint (MIT), transformers.js (Apache-2.0) + ONNX Runtime Web (MIT) for on-phone Whisper lyrics, fflate (MIT), 12 Google Fonts (OFL), Capacitor (MIT).`),
  );
}

// ---------- PHOTO (miniPaint) ----------
function openPhoto() { const f = $('#photoFrame'); if (!f.src.includes('build/photo')) f.src = 'build/photo/index.html'; }
async function photoCanvasBlob() {
  const w = $('#photoFrame').contentWindow; const L = w?.Layers; if (!L) throw new Error('Photo editor is still loading');
  const dim = L.get_dimensions(); const c = document.createElement('canvas'); c.width = dim.width; c.height = dim.height; L.convert_layers_to_canvas(c.getContext('2d'));
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
$('#photoToVideo').onclick = async () => {
  try {
    const blob = await photoCanvasBlob(); const f = new File([blob], `photo-${Date.now()}.png`, { type: 'image/png' });
    const { media } = await importWithUi([f]); if (!media.length) return;
    if (P) { addMediaToProject(P, media, clipIndexAtPlayhead() + 1); commit('Photo added'); go('editor'); } else { const p = newProject({ name: draftName('Photo edit') }); addMediaToProject(p, media); await store.saveProject(p); openProject(p.id, p); }
  } catch (e) { toast(e.message); }
};
async function sendToPhoto(blob) {
  go('photo'); const f = $('#photoFrame');
  const ready = () => f.contentWindow?.Layers;
  for (let i = 0; i < 60 && !ready(); i++) await new Promise((r) => setTimeout(r, 250));
  const url = URL.createObjectURL(blob); const img = new Image(); img.src = url; await img.decode();
  await f.contentWindow.Layers.insert({ name: 'Frame', type: 'image', data: img, width: img.naturalWidth, height: img.naturalHeight, width_original: img.naturalWidth, height_original: img.naturalHeight });
  f.contentWindow.Layers.Base_gui?.prepare_canvas?.();
}

// =====================================================================
// EDITOR
// =====================================================================
let brandLogoImg = null;
let P = null, editorPlayer = null, hist = new History(), sel = null, pps = 60, saveT = 0, following = true;
const view = $('#view');

async function openProject(id, given = null) {
  const p = given || (await store.loadProject(id)); if (!p) return toast('Draft not found');
  if (JSON.stringify(p).includes('"dv-')) await loadDvPacks(); // uses a DaVinci pack LUT: load the table before the first frame
  P = p; hist = new History(); sel = null;
  go('editor'); setTimeout(trackPending, 400);
  if (!editorPlayer) {
    editorPlayer = new Player(view, { getProject: () => P, onTime: onTime, onState: (pl) => { $('#play').textContent = pl ? '❚❚' : '▶'; following = true; } });
    await loadFonts('');
  }
  editorPlayer.t = 0;
  // missing media (deleted library item)
  const missing = []; for (const m of Object.values(p.media)) if (m.kind !== 'lut' && !(await getBlob(m.id).then(() => true, () => false))) missing.push(m.name);
  if (missing.length) toast(`Missing media: ${missing.join(', ')}. Re-import them.`, 6000);
  for (const l of pcLuts) { if (P !== p) return; if (l.dv === undefined && usesLut(l.id)) await ensureLut(l); } // pack LUTs load on demand in the compositor
  if (P !== p) return; // closed or another project opened while loading
  sizePreview(); await editorPlayer.prepare().catch((e) => toast(e.message));
  if (P !== p) return;
  // decode music for waveforms
  for (const a of P.audio) if (a.media) audioBuffer(a.media).then((b) => { a._peaks = peaksOf(b, 30); renderTimeline(); }).catch(() => {});
  renderAll();
}
const usesLut = (id) => !!P && (P.filter?.id === id || P.video.some((c) => c.filter?.id === id || c.layers?.some?.((x) => x.filter?.id === id)) || P.stickers.some((s) => s.filter?.id === id));
async function ensureLut(l) { if (editorPlayer.comp.luts.has(l.id)) return; try { editorPlayer.comp.setLut(l.id, await lutData(l)); } catch (e) { toast(`LUT ${l.name}: ${e.message}`); } }
function sizePreview() {
  const [w, h2] = frameSize(P.aspect, 720); editorPlayer.setSize(w, h2);
  $('#eAspect').textContent = P.aspect; $('#eRes').textContent = `${P.res}p`;
  fitCanvas();
}
function fitCanvas() {
  const st = $('#stage'); if (!st || !P) return; const [aw, ah] = ASPECTS[P.aspect];
  const W = st.clientWidth - 16, H = st.clientHeight - 16; const k = Math.min(W / aw, H / ah);
  $('#canvasWrap').style.width = `${Math.floor(aw * k)}px`; $('#canvasWrap').style.height = `${Math.floor(ah * k)}px`;
  drawHandles();
}
new ResizeObserver(() => { if (!$('#editor').hidden) fitCanvas(); }).observe($('#stage'));

function commit(msg) { // after a change: history already pushed by caller via before()
  if (!P) return; // an async edit finished after the editor was closed: it was saved on close
  P.updated = Date.now(); clearTimeout(saveT); const proj = P; saveT = setTimeout(() => store.saveProject(proj).catch((e) => toast(`Save failed: ${e.message}`)), 500);
  editorPlayer.prepare().then(() => editorPlayer.draw()); renderAll(); if (msg) toast(msg, 1400);
}
function before() { if (P) hist.push(P); }
$('#undo').onclick = () => { const s = hist.undo(P); if (s) { P = s; sel = null; commit('Undone'); } };
$('#redo').onclick = () => { const s = hist.redo(P); if (s) { P = s; sel = null; commit('Redone'); } };
$('#play').onclick = () => editorPlayer.toggle();
$('#eClose').onclick = async () => { editorPlayer.pause(); clearTimeout(saveT); if (P) await store.saveProject(P); closeSheet(); P = null; go('home'); };
$('#eAspect').onclick = () => openPanel('ratio');
$('#eRes').onclick = () => openPanel('export');
$('#eExport').onclick = () => openPanel('export');

function onTime(t) {
  $('#tc').textContent = `${tc(t)} / ${tc(layout(P).duration)}`;
  if (following) { const s = $('#tlScroll'); s.dataset.prog = '1'; s.scrollLeft = t * pps; }
  drawHandles();
}
function renderAll() { renderTimeline(); renderToolbar(); onTime(editorPlayer.t); }

// ---------- timeline (v7: CapCut-style tracks, each with as many rows as it needs) ----------
// Every item can be dragged without selecting it first (hold ~0.25 s, then move): left/right in time,
// up/down to another row of its track, video clips down into the overlay rows and overlays up into the
// main track. Selected items drag at once; their edges trim. The timeline scrolls both ways and can be
// made taller by dragging its top edge. Rows are packed automatically so nothing hides under anything.
const TL_PAD = () => $('#tlScroll').clientWidth / 2;
let tlDrag = null; // {lifted:true} while an item is being moved: stops scroll-seeking and page scrolling
const GROUPS = [
  { key: 'audio', type: 'audio', cls: 'atrk', icon: '♫', add: '＋ Add sound', addFn: () => openPanel('audio'), arr: () => P.audio, len: (a) => audioLen(a) },
  { key: 'text', type: 'text', cls: 'ttrk', icon: 'T', add: '＋ Add text', addFn: () => openPanel('text'), arr: () => P.text, len: (x) => x.end - x.start },
  { key: 'sticker', type: 'sticker', cls: 'strk', icon: '⧉', add: '＋ Add overlay / sticker', addFn: () => addOverlay(), arr: () => P.stickers, len: (x) => x.end - x.start },
  { key: 'effect', type: 'effect', cls: 'etrk', icon: '✺', add: '＋ Add effect', addFn: () => openPanel('effects'), arr: () => P.effects, len: (x) => x.end - x.start },
];
const grpOf = (type) => GROUPS.find((g) => g.type === type);
/** Display rows: an item keeps its chosen row unless something already sits there at that time. */
function packRows(items, len) {
  const rows = []; const out = new Map();
  const sorted = [...items].sort((a, b) => (a.row ?? 0) - (b.row ?? 0) || a.start - b.start);
  for (const it of sorted) {
    const s = it.start, e = it.start + len(it); let r = Math.max(0, it.row ?? 0);
    while ((rows[r] ||= []).some(([a, b]) => s < b - 0.001 && e > a + 0.001)) r++;
    rows[r].push([s, e]); out.set(it.id, r);
  }
  return { rowOf: out, n: Math.max(1, rows.length) };
}
const blkLabel = {
  audio: (a) => (a.mute ? '🔇 ' : '') + (a.kind === 'music' ? `♫ ${P.media[a.media]?.name || ''}` : a.kind === 'voice' ? `🎤 ${P.media[a.media]?.name || 'voice'}` : `✦ ${a.sfx || P.media[a.media]?.name || ''}`),
  text: (t) => `${t.lyric ? '♪' : 'T'} ${t.text}`,
  sticker: (s) => (s.hidden ? '🚫 ' : '') + (s.kind === 'emoji' ? s.value : s.kind === 'logo' ? (s.src || getBrand().mode !== 'bd316' ? 'Logo' : 'BD316 logo') : s.kind === 'video' ? `🎬 ${P.media[s.media]?.name || 'overlay'}` : s.kind === 'image' ? `🖼 ${P.media[s.media]?.name || 'overlay'}` : '🖼 overlay'),
  effect: (e) => `✺ ${FX_LIST.find((x) => x.id === e.type)?.name || e.type}`,
};
function renderTimeline() {
  if (!P) return; const L = layout(P), dur = L.duration, inner = $('#tlInner'), pad = TL_PAD();
  inner.style.width = `${dur * pps + pad * 2 + 120}px`; inner.style.paddingLeft = `${pad}px`;
  const px = (t) => `${t * pps}px`;
  const ruler = h('div', { class: 'ruler' });
  const step = pps > 90 ? 1 : pps > 35 ? 2 : pps > 15 ? 5 : pps > 6 ? 10 : 30;
  for (let t = 0; t <= dur + 0.01; t += step) ruler.append(h('span', { style: { left: px(t) } }, fmt(t).slice(0, 5)));
  for (const b of P.beats?.beats || []) if (b <= dur) ruler.append(h('i', { class: 'beat', style: { left: px(b) } }));
  for (const mk of P.markers || []) ruler.append(h('b', { class: 'marker', title: 'Marker (M adds, Up/Down jumps)', style: { left: px(mk) }, ondblclick: () => { before(); P.markers = P.markers.filter((x) => x !== mk); commit('Marker removed'); } }));
  // main video track
  const vrow = h('div', { class: 'trk vtrk', dataset: { group: 'video', row: '0' } }, h('span', { class: 'rowlab' }, '🎬'));
  P.video.forEach((c, i) => {
    const m = P.media[c.media] || {}; const w = clipDur(c) * pps;
    const thumbs = m.thumbs || []; const n = Math.max(1, Math.min(200, Math.ceil(w / 54)));
    const strip = h('div', { class: 'strip' }, ...Array.from({ length: n }, (_, k) => h('i', { style: thumbs.length ? { backgroundImage: `url(${thumbs[Math.floor((k / n) * thumbs.length)]})` } : {} })));
    const blk = h('div', { class: `clip${sel?.type === 'clip' && sel.id === c.id ? ' sel' : ''}`, dataset: { id: c.id }, style: { left: px(L.starts[i]), width: `${w}px` }, onclick: (e) => { e.stopPropagation(); if (!blk.dataset.dragged) select('clip', c.id); } },
      strip, h('span', { class: 'clab' }, `${c.freeze ? '❄ ' : ''}${c.reverse ? '⏪ ' : ''}${c.speed !== 1 ? `${c.speed}x ` : ''}${fmt(clipDur(c))}`), c.vol === 0 && m.kind === 'video' ? h('span', { class: 'mute' }, '🔇') : null);
    if (sel?.type === 'clip' && sel.id === c.id) blk.append(trimHandle(c, 'in'), trimHandle(c, 'out'));
    bindClip(blk, c);
    vrow.append(blk);
    if (i < P.video.length - 1) vrow.append(h('button', { class: `trBtn${c.transition?.name !== 'cut' ? ' on' : ''}`, style: { left: px(L.starts[i + 1]) }, onclick: (e) => { e.stopPropagation(); select('clip', c.id); openPanel('transitions'); }, title: c.transition?.name }, c.transition?.name !== 'cut' ? '⧓' : '|'));
  });
  vrow.append(h('button', { class: 'addEnd', style: { left: px(L.vEnd + 0.2) }, onclick: addClips, 'aria-label': 'Add clips' }, '＋'));
  const rows = [ruler, vrow];
  for (const g of GROUPS) {
    const items = g.arr(); const { rowOf, n } = packRows(items, g.len);
    const els = Array.from({ length: n + 1 }, (_, r) => h('div', { class: `trk ${g.cls}${r === n ? ' newrow' : ''}`, dataset: { group: g.key, row: String(r) } }, h('span', { class: 'rowlab' }, r === n ? '＋' : g.icon)));
    if (!items.length) els[0].append(h('button', { class: 'addRow', style: { left: px(editorPlayer?.t || 0) }, onclick: (e) => { e.stopPropagation(); g.addFn(); } }, g.add));
    for (const it of items) {
      const len = g.len(it); const isSel = sel?.id === it.id;
      const blk = h('div', { class: `${g.type === 'audio' ? `aud ${it.kind}` : 'chipBlk'}${isSel ? ' sel' : ''}`, dataset: { id: it.id }, style: { left: px(it.start), width: `${Math.max(16, len * pps)}px` }, onclick: (e) => { e.stopPropagation(); if (!blk.dataset.dragged) select(g.type, it.id); } }, h('span', {}, blkLabel[g.type](it)));
      if (g.type === 'audio' && it._peaks) { const cv = h('canvas', { class: 'wave', width: Math.min(4000, Math.max(1, Math.round(len * pps))), height: 28 }); drawWave(cv, it._peaks, it.in || 0, len); blk.prepend(cv); }
      if (isSel) blk.append(h('i', { class: 'btrim in' }), h('i', { class: 'btrim out' }));
      bindBlock(blk, it, g);
      els[rowOf.get(it.id)].append(blk);
    }
    rows.push(...els);
  }
  inner.replaceChildren(...rows);
}
function drawWave(cv, peaks, from, len) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height; ctx.fillStyle = 'rgba(255,209,102,0.55)';
  for (let x = 0; x < W; x++) { const i = Math.floor((from + (x / W) * len) * 30); const v = peaks[i] || 0; const hh = Math.max(1, v * H); ctx.fillRect(x, (H - hh) / 2, 1, hh); }
}
/** Length of an audio item on the timeline (seconds). */
function audioLen(a) {
  const full = a.kind === 'sfx' && !a.media ? (SFX_LIST.find((s) => s.id === a.sfx)?.dur || 1) : (P.media[a.media]?.duration ?? 1);
  return Math.max(0.05, (a.out ?? full) - (a.in || 0));
}
/** Times a dragged edge snaps to: beats, the playhead, clip cuts and the edges of every other item. */
function snapTimes(except) {
  const L = layout(P); const ts = [0, editorPlayer.t, ...L.starts, L.duration, ...(P.beats?.beats || [])];
  for (const a of P.audio) if (a !== except) ts.push(a.start, a.start + audioLen(a));
  for (const it of [...P.text, ...P.stickers, ...P.effects]) if (it !== except) ts.push(it.start, it.end);
  return ts;
}
const snap = (t, ts) => { if (P.noSnap) return t; const tol = 10 / pps; let best = t, d = tol; for (const x of ts) { const dd = Math.abs(x - t); if (dd < d) { d = dd; best = x; } } return best; };
/** The track row under a screen point (for moving items up and down). */
function rowAt(x, y) { const el = document.elementsFromPoint(x, y).find((e) => e.classList?.contains('trk') && e.dataset.group); return el ? { el, group: el.dataset.group, row: +el.dataset.row } : null; }
/** While dragging near an edge of the timeline, scroll it so items can travel anywhere. */
function edgeScroll(ev) {
  const r = tls.getBoundingClientRect(), z = 44;
  if (ev.clientX < r.left + z) tls.scrollLeft -= 14; else if (ev.clientX > r.right - z) tls.scrollLeft += 14;
  if (ev.clientY < r.top) tls.scrollTop -= 8; else if (ev.clientY > r.bottom) tls.scrollTop += 8; // only past the edge, so a drag along a row never drifts
}
/** Hold-to-lift: returns a promise-like gate. Moves before the hold = scrolling (released to the browser). */
/** Follow one finger until it lifts, on the window: the timeline re-renders and blocks change rows
 *  during a drag, and a captured element that leaves the page would drop the finger (Chrome Android). */
function track(pid, mv, up) {
  const m = (ev) => { if (ev.pointerId === pid) mv(ev); };
  const u = (ev) => { if (ev.pointerId !== pid) return; window.removeEventListener('pointermove', m); window.removeEventListener('pointerup', u); window.removeEventListener('pointercancel', u); up(ev); };
  window.addEventListener('pointermove', m); window.addEventListener('pointerup', u); window.addEventListener('pointercancel', u);
}
function holdGate(e, blk, onLift) {
  const x0 = e.clientX, y0 = e.clientY; let done = false;
  const cancel = () => { done = true; clearTimeout(tm); blk.removeEventListener('pointermove', pm); blk.removeEventListener('pointerup', cancel); blk.removeEventListener('pointercancel', cancel); };
  const pm = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 9) cancel(); };
  const tm = setTimeout(() => { if (done) return; cancel(); navigator.vibrate?.(12); onLift(); }, 260);
  blk.addEventListener('pointermove', pm); blk.addEventListener('pointerup', cancel); blk.addEventListener('pointercancel', cancel);
}
/** Text, stickers/overlays, effects and sounds: move in time, change row, trim edges. */
function bindBlock(blk, it, g) {
  const isAud = g.type === 'audio';
  blk.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; e.stopPropagation();
    const selected = sel?.id === it.id;
    const rc = blk.getBoundingClientRect(), lx = e.clientX - rc.left, zone = Math.min(16, rc.width / 4);
    const side = !selected ? 'move' : e.target.classList.contains('btrim') ? (e.target.classList.contains('in') ? 'in' : 'out') : lx < zone ? 'in' : lx > rc.width - zone ? 'out' : 'move';
    const start = (pid) => drag(pid, side);
    if (selected) { e.preventDefault(); start(e.pointerId); } else holdGate(e, blk, () => { sel = { type: g.type, id: it.id }; blk.classList.add('sel'); renderToolbar(); start(e.pointerId); });
  });
  function drag(pid, side) {
    try { blk.setPointerCapture(pid); } catch { /* finger already up */ }
    blk.classList.add('lifting'); $('#timeline').classList.add('dragging'); tlDrag = { lifted: true };
    let x0 = null, moved = false, target = null; const ts = snapTimes(it); const sl0 = tls.scrollLeft;
    const o = isAud ? { start: it.start, in: it.in || 0, out: it.out, len: audioLen(it) } : { start: it.start, end: it.end };
    const full = isAud ? (it.kind === 'sfx' && !it.media ? (SFX_LIST.find((s) => s.id === it.sfx)?.dur || 1) : (P.media[it.media]?.duration ?? o.len + o.in)) : 0;
    const mv = (ev) => {
      if (x0 === null) x0 = ev.clientX;
      edgeScroll(ev);
      const d = (ev.clientX - x0 + tls.scrollLeft - sl0) / pps; if (!moved && Math.abs(ev.clientX - x0) < 3 && !target) { /* wait for a real move */ }
      if (!moved) { moved = true; before(); }
      if (isAud) {
        if (side === 'move') { let st = Math.max(0, o.start + d); const sn = snap(st, ts), se = snap(st + o.len, ts) - o.len; st = Math.abs(sn - st) <= Math.abs(se - st) ? sn : se; it.start = toFrame(Math.max(0, st)); }
        else if (side === 'in') { let st = snap(o.start + d, ts); st = clamp(st, Math.max(0, o.start - o.in), o.start + o.len - 0.1); it.in = toFrame(o.in + (st - o.start)); it.start = toFrame(st); }
        else { const en = clamp(snap(o.start + o.len + d, ts), o.start + 0.1, o.start + (full - o.in)); it.out = toFrame(o.in + (en - o.start)); }
      } else {
        const len = o.end - o.start;
        if (side === 'move') { let st = Math.max(0, o.start + d); const sn = snap(st, ts), se = snap(st + len, ts) - len; st = Math.max(0, Math.abs(sn - st) <= Math.abs(se - st) ? sn : se); it.start = toFrame(st); it.end = toFrame(st + len); }
        else if (side === 'in') it.start = toFrame(clamp(snap(o.start + d, ts), 0, o.end - 0.1));
        else it.end = toFrame(Math.max(o.start + 0.1, snap(o.end + d, ts)));
      }
      if (side === 'move') { // up / down: another row of this track, or (photos/videos) the main video track
        const r = rowAt(ev.clientX, ev.clientY); $$('.trk.drop').forEach((x) => x.classList.remove('drop'));
        if (r && (r.group === g.key || (r.group === 'video' && isLayer(it)))) { target = r; r.el.classList.add('drop'); if (r.group === g.key && blk.parentNode !== r.el) r.el.append(blk); }
      }
      blk.style.left = `${it.start * pps}px`; blk.style.width = `${Math.max(14, (isAud ? audioLen(it) : it.end - it.start) * pps)}px`;
      $('#tc').textContent = `${fmt(it.start)} → ${fmt(isAud ? it.start + audioLen(it) : it.end)}`;
    };
    const up = () => {
      blk.classList.remove('lifting'); $('#timeline').classList.remove('dragging'); $$('.trk.drop').forEach((x) => x.classList.remove('drop')); tlDrag = null;
      blk.dataset.dragged = '1'; setTimeout(() => delete blk.dataset.dragged, 0);
      if (!moved) { renderAll(); return; }
      if (target?.group === 'video' && isLayer(it)) { const t = it.start; hist.stack.pop(); sel = { type: 'sticker', id: it.id }; editorPlayer.seek(t + 0.01); layerToMain(); return; }
      if (target?.group === g.key) it.row = target.row;
      commit(side === 'move' ? (target && target.group === g.key ? `Moved to row ${target.row + 1}` : 'Moved') : 'Trimmed');
    };
    track(pid, mv, up);
  }
}
/** Main-track clips: hold (selected or not) and drag left/right to reorder, or down into the overlay rows. */
function bindClip(blk, c) {
  blk.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.classList.contains('trim')) return; e.stopPropagation();
    const go = () => lift(e.pointerId, e.clientX);
    if (sel?.id === c.id) { e.preventDefault(); go(); } else holdGate(e, blk, () => { sel = { type: 'clip', id: c.id }; blk.classList.add('sel'); renderToolbar(); go(); });
  });
  function lift(pid, x0) {
    try { blk.setPointerCapture(pid); } catch { /* finger already up */ }
    let on = false, target = null; const sl0 = tls.scrollLeft; tlDrag = { lifted: true }; $('#timeline').classList.add('dragging');
    const timer = setTimeout(() => { on = true; blk.classList.add('lifting'); }, 120);
    const mv = (ev) => {
      if (!on) { if (Math.abs(ev.clientX - x0) > 6 || Math.abs(ev.movementY || 0) > 3) { clearTimeout(timer); on = true; blk.classList.add('lifting'); } else return; }
      edgeScroll(ev); const r = rowAt(ev.clientX, ev.clientY); $$('.trk.drop').forEach((x) => x.classList.remove('drop'));
      target = r && r.group === 'sticker' ? r : null; if (target) target.el.classList.add('drop');
      blk.style.transform = `translate(${ev.clientX - x0 + tls.scrollLeft - sl0}px, ${target ? 8 : 0}px)`;
    };
    const up = (ev) => {
      clearTimeout(timer);
      blk.classList.remove('lifting'); blk.style.transform = ''; tlDrag = null; $('#timeline').classList.remove('dragging'); $$('.trk.drop').forEach((x) => x.classList.remove('drop'));
      blk.dataset.dragged = '1'; setTimeout(() => delete blk.dataset.dragged, 0);
      if (!on) { renderAll(); return; }
      const L = layout(P); const i = P.video.indexOf(c); const shift = (ev.clientX - x0 + tls.scrollLeft - sl0) / pps;
      if (target) return clipToOverlay(c, Math.max(0, L.starts[i] + shift), target.row);
      const mid = L.starts[i] + clipDur(c) / 2 + shift;
      let j = P.video.findIndex((x, k) => k !== i && mid < L.starts[k] + clipDur(x) / 2); if (j < 0) j = P.video.length; if (j > i) j--;
      if (j === i) { renderAll(); return; }
      before(); P.video.splice(i, 1); P.video.splice(j, 0, c); commit(`Clip moved to place ${j + 1}`);
    };
    track(pid, mv, up);
  }
}
/** A main-track clip becomes an overlay layer at time t (picture-in-picture), keeping its trim and look. */
function clipToOverlay(c, t, row = 0) {
  if (P.video.length < 2) { renderAll(); return toast('Keep at least one clip on the main track'); }
  const m = P.media[c.media]; if (!m) return; before();
  const d = clipDur(c); P.video.splice(P.video.indexOf(c), 1);
  const s = { id: uid('s'), kind: m.kind, media: m.id, in: c.in || 0, speed: c.speed || 1, vol: c.vol ?? 1, scale: 0.5, x: 0.68, y: 0.32, start: +t.toFixed(3), end: +(t + d).toFixed(3), row, filter: c.filter, adj: c.adj, anim: { in: 'zoom', out: 'fade' } };
  P.stickers.push(s); sel = { type: 'sticker', id: s.id }; commit('Now an overlay: drag it on the video, pinch to resize'); editorPlayer.prepare?.();
}
/** Split whatever is selected at the playhead (nothing selected: the clip under the playhead). */
function splitSel() {
  const t = editorPlayer.t; const it = item();
  if (!it || sel.type === 'clip') { before(); const id = splitAt(P, t); if (id) return commit('Split'); hist.stack.pop(); return toast('Move the playhead inside the clip'); }
  if (sel.type === 'audio') return splitAudio();
  if (!(t > it.start + 0.05 && t < it.end - 0.05)) return toast('Move the playhead inside the selected item');
  before(); const b = structuredClone(it); b.id = uid(sel.type[0]);
  if (it.kf?.length) { const cut = t - it.start; b.kf = it.kf.filter((k) => k.t >= cut).map((k) => ({ ...k, t: +(k.t - cut).toFixed(3) })); it.kf = it.kf.filter((k) => k.t <= cut); }
  if (Array.isArray(it.wt)) { const cut = t - it.start; b.wt = it.wt.map((x) => +(x - cut).toFixed(3)).filter((x) => x >= 0); }
  if (b.in !== undefined) b.in = +((it.in || 0) + (t - it.start) * (it.speed || 1)).toFixed(3);
  it.end = +t.toFixed(3); b.start = +t.toFixed(3);
  const arr = { text: P.text, sticker: P.stickers, effect: P.effects }[sel.type]; arr.splice(arr.indexOf(it) + 1, 0, b); commit('Split');
}
/** Make the whole edit fit the screen width. */
function zoomFit() { const w = $('#tlScroll').clientWidth - 40; setZoom(w / Math.max(1, layout(P).duration)); tls.dataset.prog = '1'; tls.scrollLeft = editorPlayer.t * pps; }
/** Round a time to the project's frame grid (never past `max`, e.g. the end of the source file). */
const toFrame = (t, max = Infinity) => { const f = P?.fps || 30, r = Math.round(t * f) / f; return +(r > max ? Math.floor(max * f) / f : r).toFixed(5); };
function trimHandle(c, side) {
  const el = h('i', { class: `trim ${side}` });
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); el.setPointerCapture(e.pointerId); before(); const x0 = e.clientX, orig = { in: c.in, out: c.out }; const m = P.media[c.media];
    const mv = (ev) => { const d = ((ev.clientX - x0) / pps) * (c.speed || 1);
      // edits land on whole frames, like Premiere / Resolve / CapCut (v9)
      if (side === 'in') c.in = toFrame(clamp(orig.in + d, 0, c.out - 0.1)); else c.out = toFrame(clamp(orig.out + d, c.in + 0.1, m.kind === 'image' || c.freeze ? c.in + 600 : m.duration), m.kind === 'video' && !c.freeze ? m.duration : Infinity);
      renderTimeline(); editorPlayer.draw(); };
    const up = () => commit();
    track(e.pointerId, mv, up);
  });
  return el;
}
// scrubbing
const tls = $('#tlScroll');
tls.addEventListener('touchmove', (e) => { if (tlDrag?.lifted && e.cancelable) e.preventDefault(); }, { passive: false });
tls.addEventListener('scroll', () => { if (tlDrag) return; if (tls.dataset.prog === '1') { tls.dataset.prog = ''; return; } if (editorPlayer?.playing) editorPlayer.pause(); following = false; editorPlayer?.seek(tls.scrollLeft / pps); following = true; }, { passive: true });
tls.addEventListener('click', (e) => { if (e.target === tls || e.target.id === 'tlInner' || e.target.classList.contains('trk')) { sel = null; renderAll(); } });
// pinch zoom on the timeline
let pinch0 = null;
tls.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch0 = { d: Math.abs(e.touches[0].clientX - e.touches[1].clientX), pps }; }, { passive: true });
tls.addEventListener('touchmove', (e) => { if (pinch0 && e.touches.length === 2) { const d = Math.abs(e.touches[0].clientX - e.touches[1].clientX); setZoom(pinch0.pps * (d / Math.max(10, pinch0.d))); } }, { passive: true });
tls.addEventListener('touchend', () => (pinch0 = null));
function setZoom(v) { pps = clamp(v, 8, 400); renderTimeline(); onTime(editorPlayer.t); }
$('#zoomIn').onclick = () => setZoom(pps * 1.5); $('#zoomOut').onclick = () => setZoom(pps / 1.5);
$('#tSplit').onclick = () => splitSel(); $('#tDel').onclick = () => (sel ? delSel() : toast('Tap an item on the timeline first'));
$('#tFit').onclick = () => zoomFit(); $('#tSnap').onclick = () => { P.noSnap = !P.noSnap; $('#tSnap').classList.toggle('off', !!P.noSnap); toast(P.noSnap ? 'Snapping off: items move freely' : 'Snapping on: items stick to beats, cuts and other items'); };
// drag the top edge of the timeline to make it taller or shorter (remembered)
(() => {
  const tl = $('#timeline'), grip = $('#tlGrip'); const saved = +localStorage.getItem('bd316.tlh') || 0; if (saved) tl.style.height = `${saved}px`;
  grip.addEventListener('pointerdown', (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); const y0 = e.clientY, h0 = tl.getBoundingClientRect().height;
    const mv = (ev) => { const hh = clamp(h0 + (y0 - ev.clientY), 120, Math.round(window.innerHeight * 0.72)); tl.style.height = `${hh}px`; };
    const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); localStorage.setItem('bd316.tlh', String(Math.round(tl.getBoundingClientRect().height))); editorPlayer?.fit?.(); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); });
})();
// PC keyboard: S split, Delete remove, Ctrl+D duplicate, Ctrl+Z / Ctrl+Shift+Z undo / redo, space play, arrows step a frame
document.addEventListener('keydown', (e) => {
  if (!P || !$('#editor') || $('#editor').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); $(e.shiftKey ? '#redo' : '#undo').click(); }
  else if (mod && k === 'y') { e.preventDefault(); $('#redo').click(); }
  else if (mod && k === 'd') { e.preventDefault(); dupSel(); }
  else if (!mod && k === 's') splitSel();
  else if (k === 'delete' || k === 'backspace') { if (sel) { e.preventDefault(); delSel(); } }
  else if (k === ' ') { e.preventDefault(); $('#play').click(); }
  else if (k === 'arrowleft' || k === 'arrowright') { e.preventDefault(); seekTo(editorPlayer.t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / (P.fps || 30))); }
  // pro editor keys (v9): the same muscle memory as Premiere / Resolve / Final Cut
  else if (mod && k === 'a') { e.preventDefault(); select(null); toast('Tap or drag items to select them'); }
  else if (mod && (k === 'k' || k === 'b')) { e.preventDefault(); splitSel(); }
  else if (mod && k === 's') { e.preventDefault(); store.saveProject(P).then(() => toast('Saved')); }
  else if (mod && k === 'c') { const it = item(); if (it && sel.type !== 'clip') { clipboard = { type: sel.type, it: structuredClone(it) }; toast('Copied'); } }
  else if (mod && k === 'v') { if (clipboard) pasteAtPlayhead(); }
  else if (mod) return;
  else if (k === 'k') { e.preventDefault(); editorPlayer.pause(); }
  else if (k === 'l') { e.preventDefault(); if (!editorPlayer.playing) $('#play').click(); }
  else if (k === 'j') { e.preventDefault(); editorPlayer.pause(); seekTo(editorPlayer.t - 1); }
  else if (k === 'home') { e.preventDefault(); seekTo(0); }
  else if (k === 'end') { e.preventDefault(); seekTo(layout(P).duration); }
  else if (k === 'arrowup' || k === 'arrowdown') { e.preventDefault(); const pts = editPoints(), t = editorPlayer.t; const nx = k === 'arrowdown' ? pts.find((x) => x > t + 1e-3) : [...pts].reverse().find((x) => x < t - 1e-3); if (nx !== undefined) seekTo(nx); }
  else if (k === 'q' || k === 'w') { e.preventDefault(); rippleTrim(k === 'q' ? 'start' : 'end'); }
  else if (k === 'm') { e.preventDefault(); before(); P.markers = [...(P.markers || []), toFrame(editorPlayer.t)].sort((x, y) => x - y); commit('Marker added'); }
  else if (k === '=' || k === '+') { e.preventDefault(); setZoom(pps * 1.4); }
  else if (k === '-' || k === '_') { e.preventDefault(); setZoom(pps / 1.4); }
});
let clipboard = null;
function seekTo(t) { editorPlayer.seek(clamp(toFrame(t), 0, layout(P).duration)); onTime(editorPlayer.t); }
/** Every cut, every item start/end and every marker, sorted: what Up / Down jump between. */
function editPoints() {
  const L = layout(P), pts = new Set([0, L.duration, ...L.starts, ...(P.markers || [])]);
  for (const x of [...P.text, ...P.stickers, ...P.effects]) { pts.add(x.start); pts.add(x.end); }
  return [...pts].map((x) => +x.toFixed(4)).sort((a, b) => a - b);
}
/** Q / W: cut the clip under the playhead from its start (Q) or to its end (W) and close the gap. */
function rippleTrim(side) {
  const L = layout(P), t = editorPlayer.t; const i = P.video.findIndex((_, k) => t >= L.starts[k] && t < L.starts[k] + clipDur(P.video[k]));
  if (i < 0) return toast('Put the playhead over a clip');
  const c = P.video[i], into = (t - L.starts[i]) * (c.speed || 1);
  if (into < 0.04 || into > (c.out - c.in) - 0.04) return toast('Move the playhead inside the clip');
  before(); if (side === 'start') { c.in = toFrame(c.in + into); seekTo(L.starts[i]); } else c.out = toFrame(c.in + into);
  commit(side === 'start' ? 'Trimmed start to playhead' : 'Trimmed end to playhead');
}
function pasteAtPlayhead() {
  const { type, it } = clipboard, arr = { text: P.text, sticker: P.stickers, effect: P.effects, audio: P.audio }[type]; if (!arr) return;
  before(); const b = structuredClone(it); b.id = uid(type[0]); const t = toFrame(editorPlayer.t);
  if (b.end !== undefined) { const len = b.end - b.start; b.start = t; b.end = toFrame(t + len); } else b.start = t;
  arr.push(b); sel = { type, id: b.id }; commit('Pasted');
}

function select(type, id) { sel = id ? { type, id } : null; editorPlayer.skipOverlay = null; renderAll(); if (type === 'text' || type === 'sticker') { const it = item(); if (it && (editorPlayer.t < it.start || editorPlayer.t > it.end)) editorPlayer.seek(it.start + 0.01); } }
function item() { if (!sel) return null; const m = { clip: P.video, text: P.text, sticker: P.stickers, audio: P.audio, effect: P.effects }[sel.type]; return m?.find((x) => x.id === sel.id) || null; }
function clipIndexAtPlayhead() { const L = layout(P); let i = 0; P.video.forEach((_, k) => { if (editorPlayer.t >= L.starts[k]) i = k; }); return i; }
async function addClips() { const { media } = await importWithUi(await pickFiles('visual'), { deferTrack: true }); if (!media.length) return; before(); addMediaToProject(P, media, P.video.length ? clipIndexAtPlayhead() + 1 : 0); commit(`${media.length} added`); trackPending(); }

// ---------- keyframes (text, stickers, logo) ----------
/** Where a drag writes: the item itself, or (when it has keyframes) the key at the playhead, made if missing. */
/** Timeline start of an item: clips start where the layout puts them, everything else carries .start. */
function itemStart(it) { if (sel?.type === 'clip') { const i = P.video.indexOf(it); return i >= 0 ? layout(P).starts[i] : 0; } return it.start || 0; }
function itemLen(it) { return sel?.type === 'clip' ? clipDur(it) : (it.end ?? it.start) - it.start; }
const kfBase = (it) => ({ x: it.x || 0, y: it.y || 0, scale: it.scale ?? 1, rot: it.rot || 0, opacity: it.opacity ?? 1, ...(sel?.type === 'text' ? { size: it.size || 1 } : {}) });
function kfTarget(it) {
  if (!it.kf?.length) return it; const st = itemStart(it), local = +(editorPlayer.t - st).toFixed(3);
  let k = it.kf.find((x) => Math.abs(x.t - local) < 0.08);
  if (!k) { const v = keyed({ ...it, ...kfBase(it), start: st }, editorPlayer.t); k = { t: local, ...Object.fromEntries(Object.keys(kfBase(it)).map((f) => [f, v[f]])) }; it.kf.push(k); it.kf.sort((a, b) => a.t - b.t); }
  return k;
}
function addKeyframe() {
  const it = item(); if (!it) return; const st = itemStart(it), local = editorPlayer.t - st; if (local < 0 || local > itemLen(it)) return toast('Move the playhead inside the item first');
  before(); if (!it.kf?.length) it.kf = [{ t: 0, ...kfBase(it) }];
  const k = kfTarget(it); commit(`◆ Keyframe at ${local.toFixed(2)} s (${it.kf.length} keys): ${sel.type === 'clip' ? 'change Transform' : 'drag the item'} to set this key`); return k;
}
function clearKeyframes() { const it = item(); if (!it?.kf?.length) return toast('No keyframes on this item'); before(); const v = keyed({ ...it, ...kfBase(it), start: itemStart(it) }, editorPlayer.t); for (const f of Object.keys(kfBase(it))) it[f] = v[f]; delete it.kf; commit('Keyframes cleared'); }

// ---------- on-canvas editing of text/stickers ----------
/** Largest text size that still fits the frame (from the last drawn box), so a big drag cannot trap the text. */
function fitTextSize(it, want) {
  const b = editorPlayer?.boxes?.[it.id], cur = it.size || 1; if (!b || want <= cur) return want;
  const W = editorPlayer.out.width, H = editorPlayer.out.height; return Math.min(want, cur * Math.min((W * 0.98) / b.w, (H * 0.9) / b.h));
}
function drawHandles() {
  if (editorPlayer) { const st = sel && (sel.type === 'text' || sel.type === 'sticker') ? sel.id : null; if (editorPlayer.still !== st) { editorPlayer.still = st; editorPlayer.draw(); } }
  const hd = $('#handles'); hd.replaceChildren(); const it = item(); if (!it || !(sel.type === 'text' || sel.type === 'sticker')) return;
  const b0 = editorPlayer.boxes[it.id]; if (!b0) return; const k = $('#canvasWrap').clientWidth / view.width;
  // handles stay on screen even when the item is bigger than the frame or pushed off an edge (v9)
  const VW = view.width, VH = view.height, m = 14 / k, x0 = Math.max(m, Math.min(b0.x, VW - m * 3)), y0 = Math.max(m, Math.min(b0.y, VH - m * 3));
  const b = { x: x0, y: y0, w: Math.max(m * 2, Math.min(b0.x + b0.w, VW - m) - x0), h: Math.max(m * 2, Math.min(b0.y + b0.h, VH - m) - y0) };
  hd.append(h('div', { class: 'hbox', style: { left: `${b.x * k}px`, top: `${b.y * k}px`, width: `${b.w * k}px`, height: `${b.h * k}px`, transform: `rotate(${it.rot || 0}deg)` } }, h('i', { class: 'hx', onclick: () => delSel() }, '✕'), sel?.type === 'text' ? h('i', { class: 'hed', title: 'Edit text', onclick: (e) => { e.stopPropagation(); openPanel('textedit'); } }, '✎') : null, h('i', { class: 'hrot' }, '⟳'), h('i', { class: 'hsz' }, '⤡')));
}
(() => {
  const wrap = $('#canvasWrap'); let g = null; const pts = new Map(); let lastTap = { id: null, t: 0 };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('hed') || e.target.classList.contains('hx')) return; // their own click handlers
    const r = wrap.getBoundingClientRect(), k = view.width / r.width; const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); wrap.setPointerCapture(e.pointerId);
    if (pts.size === 2 && g) { const [a, b] = [...pts.values()]; g.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), s: g.it.scale || 1, rot: g.it.rot || 0, size: g.it.size || 1 }; return; }
    const cls = e.target.classList; let it = null;
    if (cls.contains('hrot') || cls.contains('hsz')) it = item();
    else { const hit = Object.entries(editorPlayer.boxes).reverse().find(([, b]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); if (hit) { const id = hit[0]; const type = P.text.some((t) => t.id === id) ? 'text' : 'sticker'; if (sel?.id !== id) select(type, id); it = item(); } }
    if (!it) { if (sel && (sel.type === 'text' || sel.type === 'sticker')) { sel = null; renderAll(); } else editorPlayer.toggle(); return; }
    // double tap on a text = type in it (CapCut)
    const now = performance.now(); if (sel?.type === 'text' && lastTap.id === sel.id && now - lastTap.t < 380 && !cls.contains('hrot') && !cls.contains('hsz')) { lastTap = { id: null, t: 0 }; openPanel('textedit'); return; } lastTap = { id: sel?.id, t: now };
    before(); const base = it; it = kfTarget(it); g = { base, it, mode: cls.contains('hrot') ? 'rot' : cls.contains('hsz') ? 'size' : 'move', x0: e.clientX, y0: e.clientY, ox: it.x, oy: it.y, s: it.scale || 1, size: it.size || 1, rot: it.rot || 0, rect: r, b: editorPlayer.boxes[it.id] };
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!g) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const r = g.rect; g.base.pinned = true; // placed by hand: the auto-fix bots leave it alone
    if (g.pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x); const f = d / g.pinch.d;
      if (sel.type === 'text') g.it.size = fitTextSize(g.it, clamp(g.pinch.size * f, 0.2, 6)); else g.it.scale = clamp(g.pinch.s * f, 0.03, 3); g.it.rot = Math.round(g.pinch.rot + ((ang - g.pinch.ang) * 180) / Math.PI); }
    else if (g.mode === 'move') { let nx = g.ox + (e.clientX - g.x0) / r.width, ny = g.oy + (e.clientY - g.y0) / r.height; if (Math.abs(nx - 0.5) < 0.015) nx = 0.5; if (Math.abs(ny - 0.5) < 0.015) ny = 0.5; g.it.x = clamp(nx, -0.2, 1.2); g.it.y = clamp(ny, -0.2, 1.2); }
    else { const cx = r.left + g.it.x * r.width, cy = r.top + g.it.y * r.height; const d0 = Math.hypot(g.x0 - cx, g.y0 - cy), d = Math.hypot(e.clientX - cx, e.clientY - cy);
      if (g.mode === 'size') { if (sel.type === 'text') g.it.size = fitTextSize(g.it, clamp(g.size * (d / d0), 0.2, 6)); else g.it.scale = clamp(g.s * (d / d0), 0.03, 3); }
      else g.it.rot = Math.round(g.rot + ((Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(g.y0 - cy, g.x0 - cx)) * 180) / Math.PI); }
    editorPlayer.draw(); drawHandles();
  });
  const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2 && g) g.pinch = null; if (!pts.size && g) { g = null; commit(); } };
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
})();

// ---------- sync (v3) ----------
/** Put the selected take in sync with the song at its place on the timeline (speed 1, in-point from the sync). */
async function lipSyncClip() {
  const c = item(); const m = c && P.media[c.media]; const music = P.audio.find((a) => a.kind === 'music'); const song = music && P.media[music.media];
  if (!m || m.kind !== 'video') return toast('Pick a video clip'); if (!song) return toast('Add the song first (Audio → Add music)');
  const { syncTakes } = await import('./sync-run.js');
  if (m.syncTried !== song.id) { busy('Matching this take to the song', null, 'its own sound, then the mouth, then the movement'); await syncTakes([m], song).catch(() => null); busy(false); await store.saveMedia(m); }
  if (!m.sync) return toast("Couldn't find where this take sits in the song (no song in its sound, no clear mouth or movement)", 5000);
  const L = layout(P); const i = P.video.indexOf(c); const songT = (music.in || 0) + (L.starts[i] - music.start); const d = clipDur(c); const a = songT - m.sync.offset;
  if (a < -0.05 || a + d > m.duration + 0.05) return toast(`This take covers the song from ${fmt(m.sync.offset)} to ${fmt(m.sync.offset + m.duration)}: move the clip there`, 5000);
  before(); c.in = +Math.max(0, a).toFixed(3); c.speed = 1; c.ramp = 'none'; c.out = +(c.in + d).toFixed(3); c.lip = true;
  commit(`🎤 In sync (${{ audio: 'by its sound', mouth: 'by the mouth', motion: 'by the movement' }[m.sync.method]})`);
}
/** Line up a separate recording (a phone mic, a mixer feed) with the camera's own sound. */
async function syncAudioItem() {
  const a = item(); if (!a?.media) return toast('Pick a recording you imported (not a built-in sound)');
  const L = layout(P); const i = P.video.findIndex((c) => P.media[c.media]?.hasAudio); if (i < 0) return toast('No video clip with sound to sync to');
  const c = P.video[i]; busy('Matching the recording to the camera sound');
  const { syncAudioToClip } = await import('./sync-run.js'); const r = await syncAudioToClip(a.media, c.media).catch(() => null); busy(false);
  if (!r) return toast("The recording and the camera sound don't match (different moment, or no sound in the clip)", 5000);
  before(); let start = L.starts[i] - r.offset - c.in + (a.in || 0); if (start < 0) { a.in = +((a.in || 0) - start).toFixed(3); start = 0; } a.start = +start.toFixed(3);
  for (const v of P.video) if (v.media === c.media) v.vol = 0;
  commit('⇋ Recording in sync · camera sound muted (Volume to bring it back)');
}

// ---------- toolbars ----------
const TOOLS = {
  root: [['✂', 'Edit', () => { if (P.video.length) select('clip', P.video[clipIndexAtPlayhead()].id); }], ['♫', 'Audio', () => openPanel('audio')], ['T', 'Text', () => openPanel('text')], ['☺', 'Stickers', () => openPanel('stickers')], ['✺', 'Effects', () => openPanel('effects')], ['◑', 'Filters', () => openPanel('filters')], ['☼', 'Adjust', () => openPanel('adjust')], ['⧓', 'Transitions', () => { if (P.video.length) select('clip', P.video[clipIndexAtPlayhead()].id); openPanel('transitions'); }], ['⚡', 'AutoCut', () => openPanel('autocut')], ['✎', 'Lyric Studio', () => openPanel('lyrics')], ['🎞', 'Free footage', () => stockPanel()], ['▭', 'Ratio', () => openPanel('ratio')], ['▒', 'Canvas', () => openPanel('canvas')], ['🤖', 'AI team', () => openPanel('ai')], ['⧉', 'Overlay', () => openPanel('overlay')], ['📐', 'Guides', () => cycleGuides()], ['＋', 'Add media', addClips]],
  layer: [['◆', 'Keyframe', () => openPanel('keys')], ['↯', 'Animation', () => openPanel('textanim')], ['🎚', 'Blend', () => openPanel('blend')], ['⬭', 'Mask', () => openPanel('mask')], ['🟩', 'Chroma key', () => openPanel('chroma')], ['◑', 'Filters', () => openPanel('filters')], ['☼', 'Adjust', () => openPanel('adjust')], ['🔊', 'Volume', () => openPanel('volume'), (x) => x.kind === 'video'], ['⏩', 'Speed', () => openPanel('layerspeed'), (x) => x.kind === 'video'], ['⇋', 'Flip', () => { const x = item(); before(); x.flip = !x.flip; commit(x.flip ? 'Flipped' : 'Unflipped'); }], ['👁', 'Hide', () => { const x = item(); before(); x.hidden = !x.hidden; commit(x.hidden ? 'Hidden (kept on the timeline)' : 'Visible'); }], ['⤓', 'To main track', () => layerToMain()], ['📋', 'Copy look', () => copyLook()], ['📌', 'Paste look', () => pasteLook()], ['⏱', 'Timing', () => openPanel('timing')], ['⧉', 'Duplicate', () => dupSel()], ['🗑', 'Delete', () => delSel()]],
  clip: [['✂', 'Split', () => splitSel()], ['⏩', 'Speed', () => openPanel('speed')], ['🔊', 'Volume', () => openPanel('volume')], ['↯', 'Animation', () => openPanel('anim')], ['⤢', 'Motion', () => openPanel('motion')], ['◆', 'Keyframe', () => openPanel('keys')], ['◑', 'Filters', () => openPanel('filters')], ['☼', 'Adjust', () => openPanel('adjust')], ['✺', 'Effects', () => openPanel('clipfx')], ['⧓', 'Transition', () => openPanel('transitions')], ['▣', 'Crop/Fit', () => openPanel('crop')], ['🎯', 'Framing', () => openPanel('framing')], ['✨', 'Auto-enhance', () => autoEnhanceClip()], ['🎯', 'Match colour', () => openPanel('match')], ['❄', 'Freeze', () => { before(); const id = freezeAt(P, editorPlayer.t); if (id) { sel = { type: 'clip', id }; commit('Freeze frame: 1.5 s hold (trim it on the timeline)'); } }], ['⏪', 'Reverse', () => { const c = item(); if (c.freeze || P.media[c.media]?.kind !== 'video') return toast('Only video clips can play backwards'); before(); c.reverse = !c.reverse; commit(c.reverse ? 'Reversed (preview steps frame by frame; export is smooth)' : 'Plays forward'); }], ['🎵', 'Extract audio', () => extractAudio()], ['📋', 'Copy look', () => copyLook()], ['📌', 'Paste look', () => pasteLook()], ['📌', 'Paste to all', () => pasteLook(true)], ['🎤', 'Lip-sync', () => lipSyncClip()], ['🌫', 'B-roll', () => { const m = P.media[item().media]; before(); m.role = roleOf(m) === 'broll' ? 'perf' : 'broll'; commit(m.role === 'broll' ? 'Marked as B-roll (cutaway)' : 'Marked as performance'); }], ['◐', 'Photoshop', () => clipToPhoto()], ['⇆', 'Replace', () => replaceClip()], ['⧉', 'Duplicate', () => dupSel()], ['🗑', 'Delete', () => delSel()]],
  text: [['✎', 'Edit', () => openPanel('textedit')], ['✂', 'Split', () => splitSel()], ['◆', 'Keyframe', () => openPanel('keys')], ['Aa', 'Style', () => openPanel('textstyle')], ['F', 'Font', () => openPanel('font')], ['●', 'Color', () => openPanel('color')], ['↯', 'Animation', () => openPanel('textanim')], ['⏱', 'Timing', () => openPanel('timing')], ['⧉', 'Duplicate', () => dupSel()], ['🗑', 'Delete', () => delSel()]],
  sticker: [['✂', 'Split', () => splitSel()], ['◆', 'Keyframe', () => openPanel('keys')], ['↯', 'Animation', () => openPanel('textanim')], ['◐', 'Opacity', () => openPanel('opacity')], ['⏱', 'Timing', () => openPanel('timing')], ['⧉', 'Duplicate', () => dupSel()], ['🗑', 'Delete', () => delSel()]],
  audio: [['⇋', 'Sync to video', () => syncAudioItem()], ['🔊', 'Volume', () => openPanel('volume')], ['🎛', 'Sound FX', () => openPanel('afx')], ['✂', 'Split', () => splitAudio()], ['◢', 'Fades', () => openPanel('fades')], ['⏱', 'Timing', () => openPanel('timing')], ['♩', 'Beats', () => openPanel('beats')], ['🔥', 'Viral moments', () => openPanel('viral')], ['🗑', 'Delete', () => delSel()]],
  effect: [['✂', 'Split', () => splitSel()], ['⏱', 'Timing', () => openPanel('timing')], ['◐', 'Amount', () => openPanel('opacity')], ['⧉', 'Duplicate', () => dupSel()], ['🗑', 'Delete', () => delSel()]],
};
function renderToolbar() {
  const set = sel ? (sel.type === 'sticker' && isLayer(item()) ? TOOLS.layer.filter((x) => !x[3] || x[3](item())) : TOOLS[sel.type]) : TOOLS.root; const tb = $('#toolbar');
  tb.replaceChildren(...(sel ? [h('button', { class: 'tool back', onclick: () => { sel = null; closeSheet(); renderAll(); } }, h('i', {}, '‹'), 'Back')] : []), ...set.map(([i, n, fn]) => h('button', { class: 'tool', onclick: fn }, h('i', {}, i), n)));
  drawHandles();
}
function dupSel() { const it = item(); if (!it) return; before(); const c = { ...structuredClone(it), id: uid(sel.type[0]) }; const arr = { clip: P.video, text: P.text, sticker: P.stickers, audio: P.audio, effect: P.effects }[sel.type]; arr.splice(arr.indexOf(it) + 1, 0, c); if (c.start !== undefined && sel.type !== 'audio') { const d = c.end - c.start; c.start = Math.min(c.end, layout(P).duration - 0.2); c.end = c.start + d; } commit('Duplicated'); }
function delSel() { const it = item(); if (!it) return; before(); if (sel.type === 'sticker' && it.kind === 'logo') P.noLogo = true; const arr = { clip: P.video, text: P.text, sticker: P.stickers, audio: P.audio, effect: P.effects }[sel.type]; arr.splice(arr.indexOf(it), 1); sel = null; closeSheet(); commit('Deleted'); }
/** 3D photo: depth from the photo, then a rendered 2.5D camera move that replaces the clip's picture. */
async function photo3DFlow(move, clip = item()) {
  const c = clip; if (!c) return null; const fromId = c.photo3d?.from || c.media, m0 = P.media[fromId]; if (m0?.kind !== 'image') { toast('Pick a photo clip first'); return null; }
  busy('3D photo: reading depth', 0, DEPTH_MOVE_NAMES[move]);
  try {
    const img = new Image(); const url = URL.createObjectURL(await getBlob(fromId)); img.src = url; await img.decode();
    const [W, H] = frameSize(P.aspect, Math.min(1080, P.res || 1080)), dur = Math.max(1, c.out - c.in);
    const { blob, depth } = await photoTo3D(img, { move, W, H, dur, depth: depthCache.get(fromId), onProgress: (f) => busy(f < 0.15 ? '3D photo: reading depth' : '3D photo: moving the camera', f, DEPTH_MOVE_NAMES[move]) });
    URL.revokeObjectURL(url); depthCache.set(fromId, depth);
    const file = new File([blob], `${(m0.name || 'photo').replace(/\.[^.]+$/, '')}-3d-${move}.mp4`, { type: 'video/mp4' });
    const { media } = await importWithUi([file]); const m = media[0]; if (!m) throw new Error('the 3D clip could not be read back');
    before(); P.media[m.id] = m; c.photo3d = { from: fromId, move }; c.media = m.id; c.kind = 'video'; c.in = 0; c.out = Math.min(m.duration, dur); c.zoom = 'none';
    await editorPlayer.prepare(); commit(`3D photo: ${DEPTH_MOVE_NAMES[move]}`); openPanel('motion'); return m;
  } catch (e) { busy(false); toast(`3D photo failed: ${e.message}`, 6000); return null; }
}
const depthCache = new Map();
async function replaceClip() { const c = item(); const { media } = await importWithUi(await pickFiles('visual', false)); if (!media[0]) return; before(); const m = media[0]; P.media[m.id] = m; const d = c.out - c.in; c.media = m.id; c.kind = m.kind; c.in = 0; c.out = m.kind === 'image' ? d : Math.min(m.duration, d); commit('Replaced'); }
// project switch shown under Ratio: faces/people stay in frame in every ratio (on by default)
function keepToggle() {
  const missing = Object.values(P.media).filter((m) => (m.kind === 'video' || m.kind === 'image') && !m.track).length;
  return h('div', { class: 'row' }, h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: P.keepInFrame !== false, onchange: (e) => { before(); P.keepInFrame = e.target.checked; commit(e.target.checked ? 'Faces stay in frame' : 'Free framing'); } }), ' 🎯 Keep faces and people in frame (every ratio, zoom and move)'),
    missing ? h('button', { class: 'pill ghost', onclick: () => reframeAI() }, `Scan ${missing} older clip(s)`) : null,
    h('div', { class: 'chips' }, ...FRAME_COMP.map(([k, n]) => h('button', { class: `chip${(P.frameComp || 'keep') === k ? ' on' : ''}`, onclick: () => { before(); P.frameComp = k; commit(`Framing: ${n}`); openPanel('ratio'); } }, n))));
}
const FRAME_COMP = [['keep', 'Keep as shot'], ['center', 'Centre subject'], ['thirds', 'Rule of thirds'], ['closeup', 'Close-up on face']];
async function reframeAI() { const { autoReframe } = await import('./ai.js'); before(); busy('AI auto-reframe', 0, 'Finding faces'); try { await autoReframe(P, (s, f) => busy('Finding faces and people', f, s)); commit('Faces and people stay in frame'); } catch (e) { toast(e.message); } busy(false); }
async function clipToPhoto() { const c = item(); const m = P.media[c.media]; if (m.kind === 'image') return sendToPhoto(await getBlob(m.id)); const cv = document.createElement('canvas'); cv.width = view.width; cv.height = view.height; cv.getContext('2d').drawImage(view, 0, 0); cv.toBlob((b) => sendToPhoto(b), 'image/png'); }

// ---------- panels (bottom sheet on phones, side panel on PC/unfolded) ----------
function closeSheet() { document.activeElement?.blur?.(); endTextSession(); $('#sheet').hidden = true; document.body.classList.remove('sheetOpen'); }
$('#sheetClose').onclick = closeSheet;
// tap on the empty area around the video = deselect the text/sticker (CapCut)
$('#stage').addEventListener('pointerdown', (e) => { if (e.target.id === 'stage' && sel && (sel.type === 'text' || sel.type === 'sticker')) { sel = null; renderAll(); } });
function sheet(title, ...content) { $('#sheetTitle').textContent = title; $('#sheetBody').replaceChildren(...content.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== '')); $('#sheet').hidden = false; document.body.classList.add('sheetOpen'); }
const slider = (label, val, min, max, step, on, fmtv = (v) => (+v).toFixed(2)) => { const o = h('output', {}, fmtv(val)); return h('label', { class: 'sl' }, h('span', {}, label), h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { o.textContent = fmtv(e.target.value); on(+e.target.value, false); }, onchange: (e) => on(+e.target.value, true) }), o); };
const grid = (items, cls = 'opts') => h('div', { class: cls }, ...items);
const opt = (label, on, active = false, extra = {}) => h('button', { class: `opt${active ? ' on' : ''}`, onclick: on, ...extra }, label);
let liveEdit = false;
/** Text typed in any box is kept as you type (like CapCut): one undo step per editing session,
 *  the preview redraws on every key, the draft is saved a moment after you stop, and closing the
 *  sheet (✓, tap outside, back) keeps it too. */
let textSession = null;
function liveText(el, set, { redraw = true } = {}) {
  const push = () => { if (!P) return; if (!textSession) { before(); textSession = { done: () => { textSession = null; P && renderAll(); } }; } set(el.value); if (redraw) editorPlayer?.draw(); P.updated = Date.now(); clearTimeout(saveT); const proj = P; saveT = setTimeout(() => store.saveProject(proj).catch((e) => toast(`Save failed: ${e.message}`)), 400); };
  el.addEventListener('input', push); el.addEventListener('change', () => { push(); endTextSession(); });
  return el;
}
function endTextSession() { if (textSession) textSession.done(); }
// ---------- scopes (v9): waveform / RGB parade / vectorscope / histogram over the preview ----------
const SCOPES = [['wave', 'Waveform'], ['parade', 'RGB parade'], ['vector', 'Vectorscope'], ['hist', 'Histogram']];
let scopeTimer = 0, scopeKind = 'wave';
setTimeout(() => { const b = $('#scopesBtn'); if (b) b.onclick = () => toggleScopes(); }, 0);
function toggleScopes(on = !$('#scopeBox') || $('#scopeBox').hidden) {
  let box = $('#scopeBox');
  if (!box) { box = h('div', { class: 'scopeBox', id: 'scopeBox' }, h('div', { class: 'scopeBar' }, ...SCOPES.map(([k, n]) => h('button', { class: `chip${k === scopeKind ? ' on' : ''}`, dataset: { scope: k }, onclick: (e) => { scopeKind = k; for (const b of box.querySelectorAll('[data-scope]')) b.classList.toggle('on', b === e.currentTarget); drawScope(); } }, n)), h('button', { class: 'chip', 'aria-label': 'Close scopes', onclick: () => toggleScopes(false) }, '✕')), h('canvas', { id: 'scopeCv', width: 256, height: 128 }), h('div', { class: 'scopeStats', id: 'scopeStats' })); $('#canvasWrap').append(box); }
  box.hidden = !on; clearInterval(scopeTimer); if (on) { drawScope(); scopeTimer = setInterval(() => { if (!$('#editor') || $('#editor').hidden) return toggleScopes(false); drawScope(); }, 200); }
}
function drawScope() {
  const src = editorPlayer?.out; const cv = $('#scopeCv'); if (!src || !cv) return;
  const sw = 160, sh = Math.max(2, Math.round((sw * src.height) / src.width)); const tmp = drawScope.tmp ||= document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
  const t = tmp.getContext('2d', { willReadFrequently: true }); t.drawImage(src, 0, 0, sw, sh); const px = t.getImageData(0, 0, sw, sh).data;
  const im = scopeImage(px, sw, sh, scopeKind); cv.width = im.w; cv.height = im.h; cv.getContext('2d').putImageData(new ImageData(im.data, im.w, im.h), 0, 0);
  const st = scopeStats(px, sw, sh); const el = $('#scopeStats'); if (el) el.textContent = `black ${Math.round(st.black * 100)} · white ${Math.round(st.white * 100)} · avg ${Math.round(st.mean * 100)}${st.clipped > 0.02 ? ` · ⚠ ${Math.round(st.clipped * 100)}% clipped` : ''}${st.crushed > 0.05 ? ` · ⚠ ${Math.round(st.crushed * 100)}% crushed` : ''}`;
}
function live(fn) { return (v, final) => { if (!liveEdit) { before(); liveEdit = true; } fn(v); editorPlayer.draw(); if (final) { liveEdit = false; commit(); } }; }
const isLayer = (x) => x && (x.kind === 'video' || x.kind === 'image');
const target = () => (sel?.type === 'clip' || (sel?.type === 'sticker' && isLayer(item())) ? item() : null);
const EMOJI = '🔥 🤘 💀 ✝️ 🙏 ⚡ 🎸 🥁 🎤 🎧 🔊 😱 😂 ❤️ 🖤 💯 👀 👑 ⭐ ✨ 💥 🩸 ⛓️ 🕊️ ☠️ 🌩️ 🌹 🥀 📣 🎶 🎵 💿 📀 🎬 📸 🏆 🙌 👏 💪 🤯 😈 😇 🫶 ❗ ❓ ➡️ ⬆️ ✅ ❌ 🆕 🔴 ⚫ ⚪ 🟥 ⬛ 💔 🌍 🇷🇴'.split(' ');

const ITEM_PANELS = new Set(['textedit', 'textstyle', 'font', 'color', 'textanim', 'keys', 'opacity', 'timing', 'blend', 'mask', 'chroma', 'afx', 'layerspeed', 'volume', 'fades']);
async function openPanel(kind) {
  const c = target(), it = item();
  if (ITEM_PANELS.has(kind) && !it) { closeSheet(); return; } // the item was deleted (or undone) while its panel was open
  switch (kind) {
    case 'filters': {
      await loadDvPacks();
      const cur = c ? c.filter : P.filter; const amt = slider('Intensity', cur?.amt ?? 1, 0, 1, 0.05, live((v) => { (c ? c.filter : P.filter).amt = v; }));
      const packs = [...new Set(pcLuts.map((l) => l.pack || 'My LUTs'))];
      const lcat = openPanel.lookCat || 'Popular'; const keepScroll = !$('#sheet').hidden && $('#sheetTitle').textContent.startsWith('Filter') ? $('#sheetBody').scrollTop : 0;
      const all = [...LOOKS.map((l) => ({ id: l.id, name: l.name, cat: l.cat })), ...pcLuts.map((l) => ({ id: l.id, name: `${l.name}`, pc: l, cat: 'My packs', pack: l.pack || 'My LUTs' }))];
      const lpack = lcat === 'My packs' && packs.includes(openPanel.lutPack) ? openPanel.lutPack : packs[0];
      const POPULAR = ['bd-night', 'teal-orange', 'warm', 'moody', 'bw', 'vintage', 'cine-blockbuster', 'film-portrait', 'neon-tokyo', 'matte-insta', 'drama-gold-black', 'mv-metal', 'skin-glow', 'night-city'];
      const inCat = lcat === 'Popular' ? all.filter((l) => l.id === 'none' || POPULAR.includes(l.id)) : all.filter((l) => l.id === 'none' || (l.cat === lcat && (!l.pc || lcat !== 'My packs' || (l.pack || 'My LUTs') === lpack)) || (lcat === 'All' && !l.pc));
      const lshow = openPanel.lutShow || 48; const looks = inCat.slice(0, lshow);
      const thumbs = await filterThumbs(looks.filter((l) => !l.pc || l.pc.dv !== undefined));
      sheet(c ? `Filter (this clip) · ${all.length} looks` : `Filter (whole video) · ${all.length} looks`,
        h('div', { class: 'chips' }, ...['Popular', 'My packs', ...LOOK_CATS].filter((k) => k !== 'My packs' || pcLuts.length).map((k) => h('button', { class: `chip${k === lcat ? ' on' : ''}`, onclick: () => { openPanel.lookCat = k; openPanel('filters'); } }, k === 'My packs' ? `★ My packs (${pcLuts.length})` : k))),
        lcat === 'My packs' && packs.length > 1 ? h('div', { class: 'chips' }, ...packs.map((k) => h('button', { class: `chip${k === lpack ? ' on' : ''}`, onclick: () => { openPanel.lutPack = k; openPanel.lutShow = 48; openPanel('filters'); } }, `${k} (${pcLuts.filter((l) => (l.pack || 'My LUTs') === k).length})`))) : null,
        grid(looks.map((l) => h('button', { class: `look${cur?.id === l.id ? ' on' : ''}`, onclick: async () => { if (l.pc) await ensureLut(l.pc); before(); if (c) c.filter = { id: l.id, amt: c.filter?.amt ?? 1, locked: true }; else { P.filter = { id: l.id, amt: P.filter.amt ?? 1 }; for (const x of P.video) if (x.filter?.arc) x.filter = { id: 'inherit', amt: 1 }; P.lookArc = null; } commit(); openPanel('filters'); } }, thumbs[l.id] ? h('img', { src: thumbs[l.id], alt: '' }) : h('i', {}, '◑'), h('small', {}, l.name))), 'looks'), inCat.length > looks.length ? h('button', { class: 'pill ghost', onclick: () => { openPanel.lutShow = lshow + 96; openPanel('filters'); } }, `Show more (${inCat.length - looks.length} left)`) : null, amt,
        c && sel.type === 'clip' ? h('button', { class: 'pill ghost', onclick: () => { before(); for (const x of P.video) x.filter = { ...c.filter }; commit('Applied to all clips'); } }, 'Apply to all clips') : null,
        h('button', { class: 'pill ghost', onclick: async () => { const fs = await pickFiles('cube', true); for (const f of fs) { const l = { id: uid('lut'), name: f.name.replace(/\.cube$/i, ''), pack: 'My LUTs', text: await f.text() }; try { await ensureLut(l); pcLuts.push(l); } catch (e) { toast(e.message); } } openPanel('filters'); } }, '＋ Import .cube LUTs'),
        h('button', { class: 'pill ghost', onclick: async () => { if (await importPackFlow()) openPanel('filters'); } }, '＋ Import LUT pack (.zip)'),
        c ? null : h('div', {}, h('h4', {}, `🎨 Look Arc: a LUT mood per song section${P.lookArc ? ` (now: ${ARCS[P.lookArc]?.name})` : ''}`),
          h('p', { class: 'hint' }, `Intro moody, verse cinematic, chorus hype, break throwback, thermal flash on drops. Uses your packs (${pcLuts.length} LUTs) where they fit, built-in looks for the rest. Clips you graded by hand keep their look.`),
          grid(Object.entries(ARCS).map(([k, a]) => opt(a.name, async () => { before(); const music = P.audio.find((x) => x.kind === 'music'); const song = music && P.media[music.media]; const r = applyLookArc(P, { an: song?.analysis, win: { start: music?.in || 0 }, luts: pcLuts, arc: k }); for (const l of pcLuts) if (P && l.dv === undefined && usesLut(l.id)) await ensureLut(l); commit(`🎨 ${a.name}: ${r.sections.map((x) => `${x.label}→${x.mood}`).join(', ')}${r.flashes ? ` · ${r.flashes} flash hits` : ''}`); openPanel('filters'); }, P.lookArc === k)))));
      if (keepScroll) $('#sheetBody').scrollTop = keepScroll;
      break;
    }
    case 'wheels': {
      const o = c ? (c.wheels ||= {}) : (P.wheels ||= {});
      const pad = (key, label) => {
        const cv = h('canvas', { class: 'wheel', width: 240, height: 240, dataset: { wheel: key } }); const w0 = rgbToWheel(o[key]); let st = { ...w0 };
        const paint = () => { const g = cv.getContext('2d'), R = 112; g.clearRect(0, 0, 240, 240);
          for (let a = 0; a < 360; a += 3) { g.beginPath(); g.moveTo(120, 120); g.arc(120, 120, R, ((a - 1.5) * Math.PI) / 180, ((a + 1.5) * Math.PI) / 180); g.fillStyle = `hsl(${(360 - a) % 360},70%,45%)`; g.fill(); }
          g.beginPath(); g.arc(120, 120, R, 0, 7); const gr = g.createRadialGradient(120, 120, 0, 120, 120, R); gr.addColorStop(0, 'rgba(40,40,40,1)'); gr.addColorStop(1, 'rgba(40,40,40,0)'); g.fillStyle = gr; g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(120 + st.x * R, 120 - st.y * R, 11, 0, 7); g.stroke(); g.beginPath(); g.moveTo(114, 120); g.lineTo(126, 120); g.moveTo(120, 114); g.lineTo(120, 126); g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); };
        const apply = live(() => { o[key] = wheelToRgb(st.x, st.y, st.master); });
        const at = (e) => { const b = cv.getBoundingClientRect(); let x = ((e.clientX - b.left) / b.width) * 2 - 1, y = -(((e.clientY - b.top) / b.height) * 2 - 1); const r = Math.hypot(x, y); if (r > 0.93) { x *= 0.93 / r; y *= 0.93 / r; } st.x = +(x / 0.93).toFixed(3); st.y = +(y / 0.93).toFixed(3); paint(); apply(); };
        cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); at(e); const mv = (ev) => at(ev), up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); apply(0, true); }; cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); });
        cv.addEventListener('dblclick', () => { st = { x: 0, y: 0, master: st.master }; paint(); apply(0, true); });
        paint();
        return h('div', { class: 'wheelBox' }, h('b', {}, label), cv, slider(key === 'lift' ? 'Blacks' : key === 'gain' ? 'Whites' : 'Mids', st.master, -1, 1, 0.01, live((v) => { st.master = v; o[key] = wheelToRgb(st.x, st.y, v); })));
      };
      sheet(c ? 'Colour wheels (this clip)' : 'Colour wheels (whole video)', h('p', { class: 'hint' }, 'Drag the dot to tint: Lift = shadows, Gamma = mid-tones, Gain = highlights. The slider under each wheel makes that range darker or brighter. Double-tap a wheel to centre it.'),
        h('div', { class: 'wheels' }, pad('lift', 'Lift'), pad('gamma', 'Gamma'), pad('gain', 'Gain')),
        h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => { before(); if (c) delete c.wheels; else delete P.wheels; commit('Wheels reset'); openPanel('wheels'); } }, 'Reset wheels'), h('button', { class: 'pill ghost', onclick: () => toggleScopes(true) }, '📊 Scopes'), h('button', { class: 'pill ghost', onclick: () => openPanel('adjust') }, '← Adjust')));
      break;
    }
    case 'curves': {
      const o = c ? (c.curves ||= { m: [], r: [], g: [], b: [] }) : (P.curves ||= { m: [], r: [], g: [], b: [] });
      const ch = openPanel.curveCh || 'm'; const col = { m: '#fff', r: '#ff5a5a', g: '#5aff7a', b: '#5a9bff' }[ch];
      const cv = h('canvas', { class: 'curve', width: 300, height: 300, dataset: { ch } }); const pts = o[ch];
      const { curveFn } = await import('./gl.js');
      const paint = () => { const g = cv.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, 300, 300); g.strokeStyle = '#333'; g.lineWidth = 1;
        for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 75, 0); g.lineTo(i * 75, 300); g.moveTo(0, i * 75); g.lineTo(300, i * 75); g.stroke(); }
        g.strokeStyle = '#444'; g.beginPath(); g.moveTo(0, 300); g.lineTo(300, 0); g.stroke();
        const f = curveFn(pts); g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); for (let x = 0; x <= 300; x += 3) { const y = 300 - f(x / 300) * 300; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
        g.fillStyle = col; for (const [x, y] of pts) { g.beginPath(); g.arc(x * 300, 300 - y * 300, 7, 0, 7); g.fill(); } };
      const commitLive = live(() => {});
      const pos = (e) => { const b = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, 1 - (e.clientY - b.top) / b.height))]; };
      cv.addEventListener('pointerdown', (e) => {
        cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); let k = pts.findIndex((q) => Math.hypot(q[0] - x, q[1] - y) < 0.06);
        if (k < 0) { pts.push([+x.toFixed(3), +y.toFixed(3)]); pts.sort((a, b) => a[0] - b[0]); k = pts.findIndex((q) => q[0] === +x.toFixed(3)); }
        const mv = (ev) => { const [nx, ny] = pos(ev); pts[k] = [+nx.toFixed(3), +ny.toFixed(3)]; pts.sort((a, b) => a[0] - b[0]); k = pts.findIndex((q) => q[0] === +nx.toFixed(3) && q[1] === +ny.toFixed(3)); paint(); commitLive(); };
        const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); paint(); commitLive(0, true); };
        cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); paint(); commitLive();
      });
      cv.addEventListener('dblclick', (e) => { const [x, y] = pos(e); const k = pts.findIndex((q) => Math.hypot(q[0] - x, q[1] - y) < 0.07); if (k >= 0) { before(); pts.splice(k, 1); paint(); editorPlayer.draw(); commit('Point removed'); } });
      paint();
      const CURVE_PRESETS = [['S-curve (punchy)', { m: [[0.25, 0.18], [0.75, 0.84]] }], ['Faded film', { m: [[0, 0.08], [0.5, 0.52], [1, 0.94]] }], ['Crushed blacks', { m: [[0.12, 0], [0.5, 0.47]] }], ['Teal shadows', { r: [[0.3, 0.24]], b: [[0.3, 0.36]] }], ['Warm highlights', { r: [[0.75, 0.81]], b: [[0.75, 0.69]] }], ['Matte', { m: [[0, 0.12], [0.3, 0.32], [1, 0.95]] }]];
      sheet(c ? 'Curves (this clip)' : 'Curves (whole video)', h('div', { class: 'chips' }, ...[['m', 'Master'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']].map(([k, n]) => h('button', { class: `chip${k === ch ? ' on' : ''}`, onclick: () => { openPanel.curveCh = k; openPanel('curves'); } }, `${n}${o[k].length ? ' •' : ''}`))),
        h('p', { class: 'hint' }, 'Tap the line to add a point, drag to bend it, double-tap a point to remove it.'), cv,
        h('div', { class: 'chips' }, ...CURVE_PRESETS.map(([n, v]) => h('button', { class: 'chip', onclick: () => { before(); for (const k of ['m', 'r', 'g', 'b']) o[k] = structuredClone(v[k] || []); commit(n); openPanel('curves'); } }, n))),
        h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => { before(); if (c) delete c.curves; else delete P.curves; commit('Curves reset'); openPanel('curves'); } }, 'Reset curves'), h('button', { class: 'pill ghost', onclick: () => toggleScopes(true) }, '📊 Scopes'), h('button', { class: 'pill ghost', onclick: () => openPanel('adjust') }, '← Adjust')));
      break;
    }
    case 'adjust': {
      const o = c ? (c.adj ||= {}) : (P.adj ||= {});
      const keys = [['exposure', 'Exposure', -2, 2], ['bright', 'Brightness', -1, 1], ['contrast', 'Contrast', -1, 1], ['satur', 'Saturation', -1, 1], ['temp', 'Temperature', -1, 1], ['tint', 'Tint', -1, 1], ['highlights', 'Highlights', -1, 1], ['shadows', 'Shadows', -1, 1], ['sharpen', 'Sharpen', 0, 1], ['vignette', 'Vignette', 0, 1], ['grain', 'Grain', 0, 1], ['fade', 'Fade', 0, 1]];
      const autoRow = h('div', { class: 'row' }, sel?.type === 'clip' ? h('button', { class: 'pill', onclick: async () => { await autoEnhanceClip(); openPanel('adjust'); } }, '✨ Auto-enhance') : null, h('button', { class: 'pill ghost', onclick: async () => { await autoEnhanceClip(true); openPanel('adjust'); } }, '✨ Auto-enhance all clips'), sel?.type === 'clip' ? h('button', { class: 'pill ghost', onclick: () => openPanel('match') }, '🎯 Match colour') : null);
      const presetRow = h('div', {}, h('h4', {}, 'Colour-correction presets'), h('div', { class: 'chips' }, ...ADJ_PRESETS.map(([n, v]) => h('button', { class: 'chip', onclick: () => { before(); for (const k of Object.keys(o)) delete o[k]; Object.assign(o, v); commit(`${n}: every slider below stays editable`); openPanel('adjust'); } }, n))));
      const proRow = h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => openPanel('wheels') }, '🎡 Colour wheels'), h('button', { class: 'pill ghost', onclick: () => openPanel('curves') }, '〰 Curves'), h('button', { class: 'pill ghost', onclick: () => toggleScopes(true) }, '📊 Scopes'));
      sheet(c ? 'Adjust (this clip)' : 'Adjust (whole video)', autoRow, proRow, presetRow, ...keys.map(([k, n, a, b]) => slider(n, o[k] || 0, a, b, 0.01, live((v) => { o[k] = v; }))), h('button', { class: 'pill ghost', onclick: () => { before(); for (const k of Object.keys(o)) delete o[k]; commit('Reset'); openPanel('adjust'); } }, 'Reset'));
      break;
    }
    case 'effects': case 'clipfx': {
      const L = layout(P); const t = editorPlayer.t; const bt = P.beats?.bpm ? 60 / P.beats.bpm : 0.5;
      const fxCat = openPanel.fxCat || FX_CATS[0];
      const addFx = (x) => { before(); P.effects.push({ id: uid('e'), type: x.id, start: +t.toFixed(3), end: +Math.min(L.duration, t + (HELD_FX.has(x.id) ? 3 : bt)).toFixed(3), amount: 1 }); commit(`${x.name} added: drag it on the ✺ lane, pull its edges to change the length`); };
      sheet(`Effects (${FX_LIST.length})`, h('p', { class: 'hint' }, 'Tap to add at the playhead. Hits last one beat, looks 3 s: drag the edges on the timeline to change.'),
        h('div', { class: 'chips' }, ...FX_CATS.map((k) => h('button', { class: `chip${k === fxCat ? ' on' : ''}`, onclick: () => { openPanel.fxCat = k; openPanel(kind); } }, k))),
        grid(FX_LIST.filter((x) => x.cat === fxCat).map((x) => opt(x.name, () => addFx(x)))),
        h('h4', {}, 'Auto on the beat'),
        grid([['punch', 'Zoom punch on downbeats'], ['shake', 'Shake on kicks'], ['flash', 'Flash on drops'], ['rgb', 'RGB on snares']].map(([id, n]) => opt(n, () => beatFx(id)))),
        h('button', { class: 'pill ghost danger', onclick: () => { before(); P.effects = []; commit('Effects cleared'); } }, 'Remove all effects'));
      break;
    }
    case 'transitions': {
      if (!c) return toast('Select a clip first');
      const all = await loadTransitions(); let q = '';
      const tags = ['popular', 'all', ...new Set(all.flatMap((x) => x.tags))].slice(0, 30);
      const POP = ['CrossZoom', 'WhipPan', 'GlitchDisplace', 'FlashFade', 'Fade', 'FadeColor', 'Directional', 'WhipSpin', 'DefocusBlur', 'CameraShake', 'SimpleZoom', 'ZoomInCircles', 'Swirl', 'Dreamy', 'FilmBurn', 'LightningFlash', 'Shockwave', 'TvStatic', 'VhsTracking', 'ImpactFrames', 'KickSnare', 'SpeedLines', 'StripDatamoshGlitch', 'WarpSpeed', 'Cube', 'Morph', 'PageCurl', 'InvertedPageCurl', 'Ripple', 'Mosaic', 'Pixelize', 'RotateScaleFade', 'LensFlare', 'LightLeak', 'GlitchMemories', 'Overexposure', 'BurnThrough', 'InkBleed', 'Shatter', 'CircleOpen'];
      let tag = 'popular';
      const dur = slider('Duration', c.transition?.dur || 0.4, 0.1, 2, 0.05, live((v) => { c.transition.dur = v; }), (v) => `${(+v).toFixed(2)}s`);
      const list = h('div', { class: 'opts tr' });
      const fill = () => list.replaceChildren(opt('None (cut)', () => { before(); c.transition = { name: 'cut', dur: 0 }; commit(); }, c.transition?.name === 'cut'),
        ...all.filter((x) => (tag === 'popular' ? POP.includes(x.n) : tag === 'all' || x.tags.includes(tag)) && (!q || x.n.toLowerCase().includes(q))).slice(0, 160).map((x) => opt(x.n, () => { before(); c.transition = { name: x.n, dur: c.transition?.dur > 0 ? c.transition.dur : 0.4, params: {} }; commit(x.n); fill(); }, c.transition?.name === x.n, { title: x.d })));
      fill();
      sheet(`Transition (${all.length})`, h('input', { placeholder: 'Search 482 transitions', oninput: (e) => { q = e.target.value.toLowerCase(); tag = 'all'; fill(); } }), h('div', { class: 'chips' }, ...tags.map((t) => h('button', { class: `chip${t === tag ? ' on' : ''}`, onclick: (e) => { tag = t; $$('.chip', e.target.parentNode).forEach((x) => x.classList.remove('on')); e.target.classList.add('on'); fill(); } }, t))), list, dur,
        h('button', { class: 'pill ghost', onclick: () => { before(); P.video.forEach((x, i) => { if (i < P.video.length - 1) x.transition = { ...c.transition }; }); commit('Applied to all'); } }, 'Apply to all cuts'));
      break;
    }
    case 'speed': {
      // log slider: 1x sits in the middle, 0.1x left, 10x right; presets for one-tap speeds (v9)
      const toPos = (v) => Math.round(Math.log10(Math.max(0.1, Math.min(10, v))) * 100), toSpd = (p) => +(10 ** (p / 100)).toFixed(2);
      const RAMP_NAMES = { none: 'Normal', montage: 'Montage (fast-slow-fast)', hero: 'Hero (slow-fast-slow)', bullet: 'Bullet time', flashIn: 'Flash in', flashOut: 'Flash out', ramp: 'Speed up' };
      sheet('Speed', h('div', { class: 'chips' }, ...[0.3, 0.5, 1, 1.5, 2, 3].map((v) => h('button', { class: `chip${Math.abs((c.speed || 1) - v) < 0.01 ? ' on' : ''}`, onclick: () => { before(); c.speed = v; commit(`Speed ${v}x`); openPanel('speed'); } }, `${v}x`))),
        slider('Speed', toPos(c.speed || 1), -100, 100, 1, live((p) => { c.speed = toSpd(p); }), (p) => `${toSpd(p).toFixed(2)}x`),
        h('h4', {}, 'Curve (speed ramp)'), grid(Object.keys(RAMPS).map((r) => opt(RAMP_NAMES[r] || r, () => { before(); c.ramp = r; commit(); openPanel('speed'); }, (c.ramp || 'none') === r))));
      break;
    }
    case 'volume': sheet('Volume', slider('Volume', (it.vol ?? 1) * 100, 0, 200, 1, live((v) => { it.vol = v / 100; it.userVol = true; }), (v) => `${Math.round(v)}%`), sel.type === 'clip' ? h('button', { class: 'pill ghost', onclick: () => { before(); for (const x of P.video) x.vol = 0; commit('All clip sound muted'); } }, 'Mute all clips') : null, nrButton(it)); break;
    case 'fades': sheet('Fades', slider('Fade in', it.fadeIn || 0, 0, 5, 0.1, live((v) => { it.fadeIn = v; }), (v) => `${(+v).toFixed(1)}s`), slider('Fade out', it.fadeOut || 0, 0, 5, 0.1, live((v) => { it.fadeOut = v; }), (v) => `${(+v).toFixed(1)}s`)); break;
    case 'anim': {
      const A = ['none', 'fade', 'zoom-in', 'zoom-out', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'rotate', 'bounce'];
      sheet('Animation', h('h4', {}, 'In'), grid(A.map((a) => opt(a, () => { before(); c.anim = { ...c.anim, in: a }; commit(); openPanel('anim'); }, c.anim?.in === a))), h('h4', {}, 'Out'), grid(A.map((a) => opt(a, () => { before(); c.anim = { ...c.anim, out: a }; commit(); openPanel('anim'); }, c.anim?.out === a))));
      break;
    }
    case 'motion': sheet('Camera move', h('p', { class: 'hint' }, 'A camera move over the whole clip. The subject stays in frame.'), grid(CAMERA_MOVES.map((z) => opt(z === 'none' ? 'No move' : z === 'fpv' ? 'FPV drone' : z[0].toUpperCase() + z.slice(1).replace('-', ' '), () => { before(); c.zoom = z; commit(); openPanel('motion'); }, (c.zoom || 'none') === z))), h('button', { class: 'pill ghost', onclick: () => { before(); const z = c.zoom || 'none'; for (const x of P.video) x.zoom = z; commit(`Camera move ${z} on every clip`); } }, 'Apply to all clips'),
      ...(P.media[c.media]?.kind === 'image' || c.photo3d ? [h('h4', {}, '🧊 3D photo (AI depth)'), h('p', { class: 'hint' }, 'Reads the depth of the photo and moves the camera through it: near things move more than far things. Runs on the phone.'), grid(DEPTH_MOVES.map((mv) => opt(DEPTH_MOVE_NAMES[mv], () => photo3DFlow(mv), c.photo3d?.move === mv))), ...(c.photo3d ? [h('button', { class: 'pill ghost', onclick: () => { before(); c.media = c.photo3d.from; c.kind = 'image'; delete c.photo3d; commit('Back to the flat photo'); openPanel('motion'); } }, '↩ Back to the flat photo')] : [])] : [])); break;
    case 'crop': sheet('Crop / Fit', grid([['cover', 'Fill frame'], ['contain', 'Fit (bars)']].map(([f, n]) => opt(n, () => { before(); c.fit = f; commit(); openPanel('crop'); }, c.fit === f))),
      slider('Zoom', c.scale || 1, 0.3, 4, 0.01, live((v) => { kfTarget(c).scale = v; })), slider('Move X', c.x || 0, -1, 1, 0.005, live((v) => { kfTarget(c).x = v; })), slider('Move Y', c.y || 0, -1, 1, 0.005, live((v) => { kfTarget(c).y = v; })), slider('Rotate', c.rot || 0, -180, 180, 1, live((v) => { kfTarget(c).rot = v; }), (v) => `${v}°`),
      h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => { before(); c.flip = !c.flip; commit(); } }, '⇋ Flip'), h('button', { class: 'pill ghost', onclick: () => { before(); Object.assign(c, { scale: 1, x: 0, y: 0, rot: 0, flip: false }); commit('Reset'); openPanel('crop'); } }, 'Reset'), h('button', { class: 'pill', onclick: reframeAI }, '🎯 AI reframe'))); break;
    case 'ratio': sheet('Ratio', grid(Object.keys(ASPECTS).map((a) => opt(a, () => { before(); P.aspect = a; commit(); sizePreview(); openPanel('ratio'); }, P.aspect === a))), keepToggle()); break;
    case 'canvas': sheet('Canvas background', grid([opt('Blur', () => { before(); P.bg = 'blur'; commit(); }, P.bg === 'blur'), ...['#000000', '#ffffff', '#e5383b', '#ffd166', '#111827', '#1e3a8a'].map((col) => h('button', { class: `sw${P.bg !== 'blur' && P.bgColor === col ? ' on' : ''}`, style: { background: col }, onclick: () => { before(); P.bg = 'color'; P.bgColor = col; commit(); } }))]), h('p', { class: 'hint' }, 'Shows around clips set to "Fit".'), h('button', { class: 'pill ghost', onclick: () => openPanel('logo') }, `🩸 BD316 logo: ${P.stickers.some((x) => x.kind === 'logo') ? 'on' : 'off'}`)); break;
    case 'audio': {
      await loadDvPacks();
      const list = h('div', { class: 'list' }), cats = h('div', { class: 'chips' });
      const addSound = async (kind) => { const { media } = await importWithUi(await pickFiles(kind, false)); const m = media[0]; if (!m) return; before(); if (m.kind === 'video') { P.media[m.id] = m; P.audio.push({ id: uid('a'), kind: 'music', media: m.id, start: editorPlayer.t, in: 0, out: m.duration, vol: 1 }); } else addMediaToProject(P, [m]); commit('Music added'); };
      const sfxDir = h('div', {}, h('h4', {}, '🔊 SFX Director: every sound gets a job'), h('p', { class: 'hint' }, 'Risers end on each chorus/drop, impacts on the downbeat, reverses into new parts, whooshes on moving transitions, shutters on photos, a drone under long intros. Uses your sound packs first.'),
        grid([['subtle', 'Subtle'], ['normal', 'Normal'], ['heavy', 'Heavy'], ['off', 'Remove']].map(([k, n]) => opt(n, async () => { before(); if (k === 'off') { P.audio = P.audio.filter((x) => !x.role); P.sfxArc = null; commit('SFX Director removed'); return; } const music = P.audio.find((x) => x.kind === 'music'); const song = music && P.media[music.media]; const r = placeSfxArc(P, { an: song?.analysis, win: { start: music?.in || 0, end: music?.out || 0 }, bank: await sfxBankFor(Date.now() % 97), level: k }); await editorPlayer.prepare(); commit(`🔊 ${r.total} sounds: ${Object.entries(r.counts).map(([a, b]) => `${b} ${a}`).join(', ')}`); }, P.sfxArc === k))));
      const duck = P.duck ||= { on: false, level: 0.3 };
      const duckRow = h('div', {}, h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: !!duck.on, onchange: (e) => { before(); duck.on = e.target.checked; commit(duck.on ? 'Auto-ducking on: the song dips under voices and clip sound' : 'Auto-ducking off'); } }), ' 🔉 Auto-ducking (song dips under voices / clip sound)'), slider('Duck to', (duck.level ?? 0.3) * 100, 5, 80, 1, live((v) => { duck.level = v / 100; }), (v) => `${Math.round(v)}%`));
      sheet('Audio', duckRow, sfxDir, h('div', { class: 'row' }, h('button', { class: 'pill', onclick: () => addSound('audio') }, '♫ Add music'), h('button', { class: 'pill ghost', onclick: () => addSound('visual') }, '🎬 Sound from a video'), h('button', { class: 'pill ghost', onclick: () => { before(); for (const c2 of P.video) c2.vol = 0; commit('Clip sound muted'); } }, 'Mute clips')), cats, list);
      renderSounds(list, cats, (s) => { before(); const t = editorPlayer.t;
        if (s.kind === 'sfx') P.audio.push({ id: uid('a'), kind: 'sfx', sfx: s.sfx, start: +t.toFixed(3), vol: 0.8 });
        else if (s.kind === 'sfx-media') { P.media[s.media.id] = s.media; P.audio.push({ id: uid('a'), kind: 'sfx', media: s.media.id, start: +t.toFixed(3), in: 0, out: s.media.duration, vol: 0.8 }); }
        else { P.media[s.media.id] = s.media; P.audio.push({ id: uid('a'), kind: 'music', media: s.media.id, start: +t.toFixed(3), in: 0, out: s.media.duration, vol: 1, fadeOut: 1 }); if (!P.beats?.beats?.length && s.media.analysis) P.beats = { bpm: s.media.analysis.bpm, beats: s.media.analysis.beats, downbeats: s.media.analysis.downbeats }; }
        commit('Sound added'); });
      break;
    }
    case 'beats': { const m = P.media[it.media]; const an = m?.analysis; sheet('Beats', h('p', {}, an ? `${an.bpm} BPM · ${an.beats.length} beats · sections: ${an.sections.map((s) => s.label).join(' › ')}` : 'No beat analysis for this sound.'), an ? h('button', { class: 'pill red', onclick: () => { before(); const off = (it.in || 0) - it.start; P.beats = { bpm: an.bpm, beats: an.beats.map((b) => b - off).filter((b) => b >= 0), downbeats: an.downbeats.map((b) => b - off).filter((b) => b >= 0) }; snapCutsToBeats(); commit('Cuts snapped to the beat'); } }, 'Snap all cuts to the beat') : null); break; }
    case 'text': {
      const proBtn = (pre, label) => h('button', { class: 'tstyle pro', onclick: () => addPro(pre) }, label);
      sheet('Text', h('div', { class: 'row' }, h('button', { class: 'pill red', onclick: () => addText('hook', 'YOUR TEXT') }, '＋ Add text'), h('button', { class: 'pill ghost', onclick: () => openPanel('lyrics') }, '✎ Lyrics / captions'), h('button', { class: 'pill ghost', onclick: () => speechCaptionsFlow() }, '💬 Auto captions (speech)')),
        h('h4', {}, '✨ Text templates (text + style + animation in one tap)'), grid(TEXT_TEMPLATES.map((tp) => { const s = STYLES[tp.style] || {}; return h('button', { class: 'tstyle', onclick: () => addTextTemplate(tp), style: { fontFamily: `"${s.font}"`, color: s.color, background: s.box && s.box !== 'none' ? s.box : '#151515' } }, tp.name); }), 'opts tstyles'),
        h('h4', {}, `🎬 Pro Titles (motion from your DaVinci "Plugin Titles" pack)`), grid(PRO_TITLES.map((pre) => proBtn(pre, pre.name)), 'opts tstyles'),
        packTitles.length ? h('details', {}, h('summary', {}, `Your imported titles (${packTitles.length})`), grid(packTitles.map((r) => proBtn({ ...recipeToTitle(r), text: (r.lines[0] || 'TITLE').replace(/four editors?/i, 'BLEEDING DEBTS 316'), sub: r.lines[1] ? 'NEW SINGLE' : '' }, `${r.name.replace(/^FOUR Editors /i, '')} · ${recipeToTitle(r).anim.in}`)), 'opts tstyles')) : null,
        h('button', { class: 'pill ghost', onclick: async () => { if (await importPackFlow()) openPanel('text'); } }, '＋ Import DaVinci titles (.zip / .drfx / .setting)'),
        h('h4', {}, 'Styles (BD316 brand first)'), grid(Object.entries(STYLES).map(([k, s]) => h('button', { class: 'tstyle', onclick: () => addText(k, s.name.toUpperCase()), style: { fontFamily: `"${s.font}"`, color: s.color, background: s.box && s.box !== 'none' ? s.box : '#151515', WebkitTextStroke: s.stroke ? `1px ${s.stroke}` : '' } }, s.name)), 'opts tstyles'),
        h('h4', {}, 'Quick hooks'), grid(['WAIT FOR THE DROP', 'POV: first time hearing this', 'NEW SINGLE OUT NOW', 'LINK IN BIO', ...(getBrand().name ? [getBrand().name] : []), ...(getBrand().mode === 'bd316' ? ['Romanian Christian metal'] : []), 'Turn the volume up 🔊', 'Which part hit hardest?'].map((t) => opt(t, () => addText('hook', t)))));
      break;
    }
    case 'textedit': {
      // a brand-new text box starts empty (its sample words are only a placeholder), so typing never appends to "YOUR TEXT"
      const fresh = it.fresh, sample = it.text;
      const ta = liveText(h('textarea', { rows: 4, class: 'textEdit', placeholder: fresh ? `Type your text (shows "${sample}" until you type)` : 'Type your text', enterkeyhint: 'done' }, fresh ? '' : it.text), (v) => { if (fresh && !v.trim()) { it.text = sample; return; } it.text = v; it.userEdited = true; delete it.fresh; delete it.wt; });
      const put = (v) => { ta.value = v; ta.dispatchEvent(new Event('input')); };
      const count = h('small', { class: 'hint' }); const upd = () => { count.textContent = `${ta.value.length} characters · ${ta.value.split('\n').length} line(s) · saved as you type`; }; ta.addEventListener('input', upd); upd();
      sheet('Edit text', ta, count, h('div', { class: 'row' }, h('button', { class: 'pill red', onclick: () => closeSheet() }, 'Done'), h('button', { class: 'pill ghost', onclick: () => put(balanceLines(ta.value, P.aspect === '9:16' ? 18 : 32)) }, '⚖ Balance lines'), h('button', { class: 'pill ghost', onclick: () => put(ta.value === ta.value.toUpperCase() ? ta.value.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : ta.value.toUpperCase()) }, 'Aa ↔ AA'), h('button', { class: 'pill ghost', onclick: () => put('') }, 'Clear')));
      const focusEnd = () => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }; focusEnd(); setTimeout(() => { if (document.activeElement !== ta && !$('#sheet').hidden) focusEnd(); }, 60); break; }
    case 'textstyle': sheet('Style', grid(Object.entries(STYLES).map(([k, s]) => h('button', { class: `tstyle${it.style === k ? ' on' : ''}`, onclick: () => { before(); it.style = k; it.custom = {}; commit(); openPanel('textstyle'); }, style: { fontFamily: `"${s.font}"`, color: s.color, background: s.box && s.box !== 'none' ? s.box : '#151515' } }, s.name)), 'opts tstyles'),
      slider('Size', it.size || 1, 0.3, 4, 0.05, live((v) => { it.size = v; })), slider('Opacity', it.opacity ?? 1, 0, 1, 0.05, live((v) => { it.opacity = v; })),
      h('div', { class: 'row' }, ...['box', 'stroke', 'shadow'].map((k) => h('button', { class: 'pill ghost', onclick: () => { before(); it.custom = { ...(it.custom || {}) }; if (k === 'box') it.custom.box = (it.custom.box ?? STYLES[it.style]?.box) && (it.custom.box ?? STYLES[it.style]?.box) !== 'none' ? 'none' : '#e5383b'; if (k === 'stroke') it.custom.stroke = it.custom.stroke ? '' : '#000000'; if (k === 'shadow') it.custom.shadow = !it.custom.shadow; commit(); } }, `Toggle ${k}`)))); break;
    case 'font': sheet('Font', grid(FONTS.map((f) => h('button', { class: `tstyle${(it.custom?.font || STYLES[it.style]?.font) === f.id ? ' on' : ''}`, style: { fontFamily: `"${f.id}"` }, onclick: () => { before(); it.custom = { ...(it.custom || {}), font: f.id, weight: f.weight || 400, style: f.style }; commit(); openPanel('font'); } }, f.brand ? `${f.id} (BD316)` : f.id)), 'opts tstyles')); break;
    case 'color': {
      const cols = ['#ffffff', '#000000', '#e5383b', '#ffd166', '#00e5ff', '#7CFC00', '#ff69b4', '#8b5cf6', '#f97316', '#94a3b8'];
      const sw = (key) => grid(cols.map((col) => h('button', { class: 'sw', style: { background: col }, onclick: () => { before(); it.custom = { ...(it.custom || {}), [key]: col }; commit(); } })).concat(h('input', { type: 'color', value: it.custom?.[key] || '#ffffff', onchange: (e) => { before(); it.custom = { ...(it.custom || {}), [key]: e.target.value }; commit(); } })), 'swatches');
      sheet('Colour', h('h4', {}, 'Text'), sw('color'), h('h4', {}, 'Highlight word (lyrics)'), sw('active'), h('h4', {}, 'Outline'), sw('stroke'), h('h4', {}, 'Box'), sw('box')); break;
    }
    case 'textanim': { const a = it.anim ||= {}; const row = (k) => grid(TEXT_ANIMS[k].map((x) => opt(x, () => { before(); a[k] = x; commit(); openPanel('textanim'); }, (a[k] || 'none') === x))); sheet('Animation', h('h4', {}, 'In'), row('in'), slider('In duration', a.inSec || 0.35, 0.1, 2.5, 0.05, live((v) => { a.inSec = v; }), (v) => `${(+v).toFixed(2)}s`), h('h4', {}, 'Out'), row('out'), slider('Out duration', a.outSec || 0.3, 0.1, 2.5, 0.05, live((v) => { a.outSec = v; }), (v) => `${(+v).toFixed(2)}s`), h('h4', {}, 'Loop'), row('loop'),
      h('button', { class: 'pill ghost', onclick: () => { before(); const arr = sel.type === 'text' ? P.text.filter((x) => !!x.lyric === !!it.lyric) : P.stickers.filter((x) => x.kind !== 'logo'); for (const x of arr) x.anim = { ...a }; commit(`Animation applied to ${arr.length} ${sel.type === 'text' ? (it.lyric ? 'lyric lines' : 'texts') : 'layers'}`); } }, sel.type === 'text' ? (it.lyric ? 'Apply to all lyric lines' : 'Apply to all texts') : 'Apply to all layers'),
      it.style === 'pro' ? h('h4', {}, 'Pro bar') : null, it.style === 'pro' ? grid(PRO_BARS.map((x) => opt(x, () => { before(); it.pro = { ...(it.pro || {}), bar: x }; commit(); openPanel('textanim'); }, (it.pro?.bar || 'none') === x))) : null,
      it.style === 'pro' ? h('label', { class: 'lbl' }, 'Second line') : null, it.style === 'pro' ? h('input', { value: it.sub || '', oninput: (e) => { it.sub = e.target.value; editorPlayer.draw(); }, onchange: () => commit() }) : null); break; }
    case 'keys': {
      const n = it.kf?.length || 0, st = itemStart(it), props = Object.keys(kfBase(it));
      const PN = { x: 'Left-right', y: 'Up-down', scale: 'Size', size: 'Text size', rot: 'Rotation', opacity: 'Opacity' };
      const fmtv = (f, v) => (f === 'rot' ? `${Math.round(v)}°` : f === 'opacity' ? `${Math.round(v * 100)}%` : (+v).toFixed(2));
      const lanes = n ? h('div', { class: 'kfLanes' }, ...props.map((f) => h('div', { class: 'kfLane' }, h('span', {}, PN[f]), h('div', { class: 'kfTrack' }, ...it.kf.filter((k) => k[f] !== undefined).map((k) => h('i', { title: `${PN[f]} ${fmtv(f, k[f])} at ${k.t.toFixed(2)} s`, style: { left: `${(100 * k.t) / Math.max(0.01, itemLen(it))}%` } })))))) : null;
      sheet(`◆ Keyframes${sel.type === 'clip' ? ' (clip)' : ''}`, h('p', { class: 'hint' }, sel.type === 'clip' ? 'Animate the clip: move the playhead, Add keyframe, then change Transform (zoom, move, rotate) or Opacity. Each property eases on its own lane.' : 'Move the playhead, tap Add keyframe, then drag / pinch / rotate the item. Each property has its own lane: a key can hold only the ones you tick.'),
        h('div', { class: 'row wrap' }, h('button', { class: 'pill red', onclick: () => { addKeyframe(); openPanel('keys'); } }, '◆ Add keyframe here'), sel.type === 'clip' ? h('button', { class: 'pill ghost', onclick: () => openPanel('transform') }, '⤢ Transform') : null, h('button', { class: 'pill ghost', onclick: () => { clearKeyframes(); openPanel('keys'); } }, 'Clear keyframes')),
        lanes,
        n ? h('div', { class: 'list' }, ...it.kf.map((k, i) => h('div', { class: 'kfRow' },
          h('div', { class: 'row' }, h('button', { class: 'icon', 'aria-label': `Go to key ${i + 1}`, onclick: () => { editorPlayer.seek(st + k.t); onTime(editorPlayer.t); } }, '◆'), h('b', {}, `Key ${i + 1} · ${k.t.toFixed(2)} s`), h('span', { class: 'grow' }),
            h('select', { 'aria-label': 'Ease into the next key', onchange: (e) => { before(); k.ease = e.target.value; if (k.ease === 'smooth') delete k.ease; commit(`Ease: ${EASE_NAMES[e.target.value]}`); } }, ...Object.entries(EASE_NAMES).map(([v, nm]) => h('option', { value: v, selected: (k.ease || 'smooth') === v }, nm))),
            h('button', { class: 'pill ghost', 'aria-label': `Delete key ${i + 1}`, onclick: () => { before(); it.kf.splice(i, 1); if (!it.kf.length) delete it.kf; commit(); openPanel('keys'); } }, '✕')),
          h('div', { class: 'chips' }, ...props.map((f) => h('button', { class: `chip${k[f] !== undefined ? ' on' : ''}`, title: k[f] !== undefined ? 'In this key: tap to take it out (that property then ignores this key)' : 'Not in this key: tap to add it at its current value', onclick: () => { before(); if (k[f] !== undefined) { if (props.filter((q) => k[q] !== undefined).length > 1) delete k[f]; } else { const v = keyed({ ...it, ...kfBase(it), start: st, kf: it.kf.filter((q) => q !== k) }, st + k.t); k[f] = v[f]; } commit(); openPanel('keys'); } }, `${PN[f]}${k[f] !== undefined ? ` ${fmtv(f, k[f])}` : ''}`)))))) : h('p', { class: 'hint' }, 'No keyframes yet.'));
      break;
    }
    case 'logo': {
      const lg = P.stickers.find((x) => x.kind === 'logo'); const on = !!lg;
      const corner = (cn) => { before(); const sp = logoSpot(P.aspect, cn); if (!lg) { P.noLogo = false; P.stickers.push({ id: uid('s'), kind: 'logo', ...logoSrc(), start: 0, end: +layout(P).duration.toFixed(3), ...sp, scale: 0.22, rot: 0, opacity: 0.85, anim: { in: 'fade', out: 'none' } }); } else Object.assign(lg, sp, { pinned: true }); commit('Logo moved'); openPanel('logo'); };
      sheet(getBrand().mode === 'bd316' ? '🩸 BD316 logo' : '🏷 Logo', h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => { before(); if (e.target.checked) { P.noLogo = false; const sp = logoSpot(P.aspect, localStorage.getItem('logoCorner') || undefined); P.stickers.push({ id: uid('s'), kind: 'logo', ...logoSrc(), start: 0, end: +layout(P).duration.toFixed(3), ...sp, scale: +(localStorage.getItem('logoScale') || 0.22), rot: 0, opacity: 0.85, anim: { in: 'fade', out: 'none' } }); } else { P.stickers = P.stickers.filter((x) => x.kind !== 'logo'); P.noLogo = true; } commit(e.target.checked ? 'Logo on' : 'Logo off: the QA army won\'t add it back'); openPanel('logo'); } }), ' Show the BD316 logo on this video'),
        h('h4', {}, 'Corner'), grid([['tl', '↖ Top left'], ['tr', '↗ Top right'], ['bl', '↙ Bottom left'], ['br', '↘ Bottom right']].map(([k, n]) => opt(n, () => corner(k)))),
        lg ? slider('Size', lg.scale, 0.08, 0.5, 0.01, live((v) => { lg.scale = v; lg.pinned = true; })) : null,
        lg ? slider('Opacity', lg.opacity ?? 0.85, 0.2, 1, 0.05, live((v) => { lg.opacity = v; })) : null,
        h('p', { class: 'hint' }, 'Drag it on the video for any other spot. The default for new videos is in Settings → Brand.'));
      break;
    }
    case 'opacity': sheet(sel.type === 'effect' ? 'Amount' : 'Opacity', slider(sel.type === 'effect' ? 'Amount' : 'Opacity', sel.type === 'effect' ? it.amount ?? 1 : it.opacity ?? 1, 0, sel.type === 'effect' ? 2 : 1, 0.05, live((v) => { if (sel.type === 'effect') it.amount = v; else it.opacity = v; })), sel.type === 'sticker' ? slider('Size', it.scale || 0.3, 0.03, 2, 0.01, live((v) => { it.scale = v; })) : null); break;
    case 'timing': {
      const D = layout(P).duration; const isAud = sel.type === 'audio';
      sheet('Timing', slider('Start', it.start, 0, D, 0.01, live((v) => { const d = (it.end ?? 0) - it.start; it.start = v; if (!isAud) it.end = v + d; }), (v) => fmt(+v)), !isAud ? slider('Length', it.end - it.start, 0.1, Math.max(1, D), 0.05, live((v) => { it.end = it.start + v; }), (v) => `${(+v).toFixed(2)}s`) : null,
        h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => { before(); const d = (it.end ?? it.start) - it.start; it.start = +editorPlayer.t.toFixed(3); if (!isAud) it.end = it.start + d; commit('Starts at playhead'); } }, 'Start here'), !isAud ? h('button', { class: 'pill ghost', onclick: () => { before(); it.end = Math.max(it.start + 0.1, +editorPlayer.t.toFixed(3)); commit('Ends at playhead'); } }, 'End here') : null, !isAud ? h('button', { class: 'pill ghost', onclick: () => { before(); it.start = 0; it.end = D; commit('Whole video'); } }, 'Whole video') : null));
      break;
    }
    case 'overlay': {
      const lib = Object.values(P.media).filter((m) => m.kind === 'video' || m.kind === 'image');
      sheet('⧉ Overlay (picture-in-picture)', h('p', { class: 'hint' }, 'Put a video or photo ON TOP of the main track: a second camera angle, a reaction, a logo sting, a green-screen shot. Then use Blend, Mask and Chroma key like a layer in Premiere.'),
        h('div', { class: 'row' }, h('button', { class: 'pill', onclick: () => addOverlay() }, '＋ From gallery'), h('button', { class: 'pill ghost', onclick: () => addImageSticker(true) }, '✂ Cut-out person (AI)')),
        lib.length ? h('h4', {}, 'From this project') : null,
        lib.length ? h('div', { class: 'libGrid' }, ...lib.map((m) => h('button', { class: 'lib', style: m.thumbs?.[0] ? { backgroundImage: `url(${m.thumbs[0]})` } : {}, onclick: () => addOverlay(m) }, h('span', {}, m.kind === 'video' ? fmt(m.duration) : '📷')))) : null);
      break;
    }
    case 'blend': sheet('🎚 Blend', slider('Opacity', (it.opacity ?? 1) * 100, 0, 100, 1, live((v) => { it.opacity = v / 100; }), (v) => `${Math.round(v)}%`), h('p', { class: 'hint' }, 'Screen / Lighten drop out black backgrounds (fire, light leaks, smoke). Multiply drops out white (paper, ink).'),
      grid(BLENDS.map(([b, n]) => opt(n, () => { before(); it.blend = b; commit(n); openPanel('blend'); }, (it.blend || 'source-over') === b)))); break;
    case 'mask': {
      const m = it.mask ||= { shape: 'none', size: 1, feather: 0, angle: 0 };
      sheet('⬭ Mask', grid(MASKS.map(([k, n]) => opt(n, () => { before(); m.shape = k; commit(n); openPanel('mask'); }, (m.shape || 'none') === k))),
        slider('Size', (m.size ?? 1) * 100, 10, 150, 1, live((v) => { m.size = v / 100; }), (v) => `${Math.round(v)}%`),
        slider('Feather', (m.feather || 0) * 100, 0, 100, 1, live((v) => { m.feather = v / 100; }), (v) => `${Math.round(v)}%`),
        slider('Rotate', m.angle || 0, -180, 180, 1, live((v) => { m.angle = v; }), (v) => `${Math.round(v)}°`),
        m.shape === 'round' ? slider('Corners', (m.round ?? 0.18) * 100, 0, 50, 1, live((v) => { m.round = v / 100; }), (v) => `${Math.round(v)}%`) : null,
        m.shape === 'linear' ? slider('Position', (m.pos ?? 0) * 100, -50, 50, 1, live((v) => { m.pos = v / 100; }), (v) => `${Math.round(v)}%`) : null,
        h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: !!m.invert, onchange: (e) => { before(); m.invert = e.target.checked; commit(); } }), ' Invert (show the outside)'),
        slider('Border', it.border?.width || 0, 0, 1, 0.05, live((v) => { it.border = { ...(it.border || { color: '#ffffff' }), width: v }; })),
        h('div', { class: 'row' }, ...['#ffffff', '#e5383b', '#ffd166', '#000000'].map((col) => h('button', { class: 'swatch', style: { background: col }, onclick: () => { before(); it.border = { ...(it.border || { width: 0.3 }), color: col }; commit(); } }))));
      break;
    }
    case 'chroma': {
      const k = it.chroma ||= { on: false, color: [0, 1, 0], sim: 0.4, smooth: 0.1, spill: 0.5 };
      sheet('🟩 Chroma key', h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: !!k.on, onchange: (e) => { before(); k.on = e.target.checked; commit(k.on ? 'Chroma key on' : 'Chroma key off'); } }), ' Remove a colour (green / blue screen)'),
        grid([...KEY_PRESETS.map(([id, col, n]) => opt(n, () => { before(); k.on = true; k.color = col; commit(n); openPanel('chroma'); }, k.on && k.color.join() === col.join())), opt('🎯 Auto-detect', () => autoKey(it), false)]),
        slider('Strength', (k.sim ?? 0.4) * 100, 0, 100, 1, live((v) => { k.sim = v / 100; }), (v) => `${Math.round(v)}%`),
        slider('Edge softness', (k.smooth ?? 0.1) * 100, 0, 100, 1, live((v) => { k.smooth = v / 100; }), (v) => `${Math.round(v)}%`),
        slider('Spill removal', (k.spill ?? 0.5) * 100, 0, 100, 1, live((v) => { k.spill = v / 100; }), (v) => `${Math.round(v)}%`));
      break;
    }
    case 'framing': {
      sheet('🎯 Framing (this clip)', h('label', { class: 'lbl' }, h('input', { type: 'checkbox', checked: c.track !== false, onchange: (e) => { before(); c.track = e.target.checked ? undefined : false; commit(e.target.checked ? 'This clip follows the subject' : 'This clip: free framing (your position is kept)'); if (e.target.checked && !P.media[c.media]?.track) reframeAI(); } }), ' Follow the subject (faces / people stay in frame)'),
        h('h4', {}, 'Composition'), grid([['', 'Same as project'], ...FRAME_COMP].map(([k, n]) => opt(n, () => { before(); if (k) c.frameComp = k; else delete c.frameComp; commit(`Framing: ${n}`); openPanel('framing'); }, (c.frameComp || '') === k))),
        h('p', { class: 'hint' }, 'Every option keeps the whole subject inside the frame; Close-up zooms in on the face (up to 2.6x) and leaves headroom like a camera operator would.'));
      break;
    }
    case 'match': {
      const others = P.video.filter((x) => x !== c);
      sheet('🎯 Match colour', h('p', { class: 'hint' }, 'Pick the shot whose light and colour you like: this clip is graded to match it (exposure, contrast, white balance, saturation). Like Shot Match in DaVinci Resolve.'),
        h('div', { class: 'row' }, h('button', { class: 'pill', onclick: () => matchAll(c) }, '⇉ Match ALL clips to this one')),
        h('div', { class: 'libGrid' }, ...others.slice(0, 40).map((o) => { const m = P.media[o.media]; return h('button', { class: 'lib', style: m?.thumbs?.[0] ? { backgroundImage: `url(${m.thumbs[0]})` } : {}, onclick: async () => { const [a, b] = await Promise.all([clipStats(c), clipStats(o)]); const adj = matchTo(a, b); if (!adj) return toast('Could not read the frames'); before(); c.adj = { ...(c.adj || {}), ...adj }; commit('Matched: fine-tune in Adjust'); closeSheet(); } }, h('span', {}, `#${P.video.indexOf(o) + 1}`)); })));
      break;
    }
    case 'viral': {
      const m = P.media[it.media]; const an = m?.analysis; if (!an) { sheet('🔥 Viral moments', h('p', {}, 'This sound has no beat analysis yet (add it as music).')); break; }
      const len = +(localStorage.getItem('viralLen') || 15); const list = viralMoments(an, { len, count: 6, singing: m.singing });
      sheet('🔥 Viral moments', h('p', { class: 'hint' }, 'The parts of this track most likely to make people replay: scored on how hard it hits in the first 3 s, chorus/drop, energy, rhythm and repetition.'),
        h('div', { class: 'chips' }, ...[7, 15, 30, 60].map((n) => h('button', { class: `chip${n === len ? ' on' : ''}`, onclick: () => { localStorage.setItem('viralLen', n); openPanel('viral'); } }, `${n} s`))),
        h('div', { class: 'list' }, ...list.map((v, i) => h('div', { class: 'row vm' }, h('b', {}, `${i + 1}. ${fmt(v.start)}–${fmt(v.end)} · ${v.score}/100`), h('span', { class: 'hint' }, v.why.join(' · ')),
          h('button', { class: 'pill ghost', onclick: () => editorPlayer.audition(it.media, it.media, v.start, v.end - v.start) }, '▶ Hear'),
          h('button', { class: 'pill', onclick: () => { before(); it.in = v.start; it.out = v.end; it.start = 0; commit(`Using ${fmt(v.start)}–${fmt(v.end)}: run AutoCut or AI Director to re-cut on it`); } }, '✓ Use this part')))),
        list.length ? null : h('p', {}, 'Track too short for this length.'));
      break;
    }
    case 'afx': {
      const f = it.afx ||= { preset: 'none', bass: 0, mid: 0, treble: 0 };
      sheet('🎛 Sound FX', h('p', { class: 'hint' }, 'Applied to this sound in the preview and the export. Voice enhance = de-rumble + presence + gentle compressor, like a studio vocal chain.'), nrButton(it),
        grid(AFX_PRESETS.map(([k, n]) => opt(n, () => { before(); f.preset = k; commit(n); openPanel('afx'); }, (f.preset || 'none') === k))),
        h('h4', {}, 'EQ'), slider('Bass', f.bass || 0, -12, 12, 0.5, live((v) => { f.bass = v; }), (v) => `${(+v).toFixed(1)} dB`), slider('Mid', f.mid || 0, -12, 12, 0.5, live((v) => { f.mid = v; }), (v) => `${(+v).toFixed(1)} dB`), slider('Treble', f.treble || 0, -12, 12, 0.5, live((v) => { f.treble = v; }), (v) => `${(+v).toFixed(1)} dB`),
        h('p', { class: 'hint' }, 'Press play to hear it (changes apply from the next play).'));
      break;
    }
    case 'layerspeed': sheet('Speed (overlay)', slider('Speed', it.speed || 1, 0.25, 4, 0.05, live((v) => { it.speed = v; }), (v) => `${(+v).toFixed(2)}x`), slider('Start inside the clip', it.in || 0, 0, Math.max(0.1, (P.media[it.media]?.duration || 1) - 0.1), 0.05, live((v) => { it.in = v; }), (v) => fmt(v))); break;
    case 'stickers': sheet('Stickers', h('div', { class: 'row' }, h('button', { class: 'pill', onclick: () => openPanel('logo') }, '🏷 Logo on/off'), h('button', { class: 'pill ghost', onclick: addImageSticker }, '＋ Photo / PNG'), h('button', { class: 'pill ghost', onclick: () => addImageSticker(true) }, '✂ Cut out person (AI)'), h('button', { class: 'pill ghost', onclick: () => addImageSticker('object') }, '✂ Cut out any object (AI)'), h('button', { class: 'pill ghost', onclick: () => cutOutFrame() }, '✂ Cut out this video frame')), grid(EMOJI.map((e) => h('button', { class: 'emoji', onclick: () => addSticker({ kind: 'emoji', value: e }) }, e)), 'emojis')); break;
    case 'lyrics': {
      const cur = P.text.filter(isLyric).sort((a, b) => a.start - b.start).map((t) => t.text).join('\n');
      const ta = h('textarea', { rows: 7, placeholder: 'Optional: paste your lyrics (one line per line on screen). With them, detection keeps YOUR words and only takes the timing from the song.' }, P.lyricSheet || localStorage.getItem('lyricSheet') || cur); ta.value = P.lyricSheet || localStorage.getItem('lyricSheet') || cur;
      const lines = () => ta.value.split('\n').map((l) => l.trim()).filter(Boolean);
      const pref = { model: localStorage.getItem('lyricModel') || 'base', lang: localStorage.getItem('lyricLang') || '' };
      const chipRow = (arr, key, store) => h('div', { class: 'chips' }, ...arr.map(([v, n]) => h('button', { class: `chip${pref[key] === v ? ' on' : ''}`, onclick: (e) => { pref[key] = v; localStorage.setItem(store, v); $$('.chip', e.target.parentNode).forEach((x) => x.classList.remove('on')); e.target.classList.add('on'); } }, n)));
      const nLyr = P.text.filter(isLyric).length, nRev = P.text.filter((t) => isLyric(t) && t.review?.length).length;
      sheet('Lyric Studio',
        h('h4', {}, '🎤 Detect the lyrics from the song (on the phone)'),
        h('p', { class: 'hint' }, 'Whisper listens to the vocals and times every word. Paste your lyrics first for perfect words; otherwise it writes what it hears and you fix it in ✎ Edit lyrics.'),
        ta, h('label', { class: 'lbl' }, 'Language'), chipRow([['', 'Auto'], ['en', 'English'], ['ro', 'Română']], 'lang', 'lyricLang'),
        h('label', { class: 'lbl' }, 'Model (downloaded once, then offline)'), chipRow(Object.entries(LYRIC_MODELS).map(([k, m]) => [k, m.name]), 'model', 'lyricModel'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'pill red', onclick: () => detectLyricsFlow({ sheet: lines(), model: pref.model, lang: pref.lang || null }) }, '🎤 Detect lyrics'),
          P.lyricWords?.length ? h('button', { class: 'pill', onclick: () => detectLyricsFlow({ sheet: lines(), reuse: true }) }, '⟲ Re-align to my text') : null,
          nLyr ? h('button', { class: 'pill', onclick: () => openPanel('lyricedit') }, `✎ Edit lyrics (${nLyr}${nRev ? ` · ${nRev} to check` : ''})`) : null),
        h('h4', {}, 'Or time them yourself'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'pill ghost', onclick: () => { before(); const grid2 = P.beats?.downbeats?.length ? P.beats.downbeats : (P.beats?.cuts?.length ? P.beats.cuts : layout(P).starts); placeLyrics(P, lines(), grid2, layout(P).duration, P.text.find(isLyric)?.style || 'lyric'); commit('Lyrics placed on the bars'); closeSheet(); } }, 'Place on the beat'),
          h('button', { class: 'pill ghost', onclick: () => { closeSheet(); tapToTime(lines()); } }, '👆 Tap to time'),
          h('button', { class: 'pill ghost', onclick: async () => { const { lyricKeywords } = await import('./stock.js'); stockPanel(lyricKeywords(lines(), 2).join(' ')); } }, '🎞 Free footage for these words'),
          h('button', { class: 'pill ghost', onclick: () => autoCaptionsPC() }, 'Auto lyrics (PC Whisper)')),
        h('p', { class: 'hint' }, 'Every line stays a normal text you can move, restyle or retime on the timeline. Words light up as they are sung.'));
      break;
    }
    case 'lyricedit': {
      const items = P.text.filter(isLyric).sort((a, b) => a.start - b.start);
      const D = layout(P).duration;
      const row = (t, i) => {
        const inp = h('input', { value: t.text, class: t.review?.length ? 'warn' : '', title: t.review?.length ? `Check: ${t.review.join(', ')}` : '' }); inp.value = t.text;
        const words0 = t.text.split(/\s+/).length; liveText(inp, (v) => { t.text = v; t.userEdited = true; if (v.split(/\s+/).length !== words0) delete t.wt; delete t.review; });
        const nudge = (k, d) => () => { before(); t[k] = +Math.min(D, Math.max(0, t[k] + d)).toFixed(2); if (t.end <= t.start + 0.2) t.end = +(t.start + 0.3).toFixed(2); commit(); openPanel('lyricedit'); };
        return h('div', { class: `lyrRow${t.review?.length ? ' check' : ''}` },
          h('button', { class: 'icon', title: 'Play this line', onclick: () => { editorPlayer.seek(t.start); editorPlayer.play(); setTimeout(() => editorPlayer.pause(), Math.max(400, (t.end - t.start) * 1000 + 200)); } }, '▶'),
          h('div', { class: 'lyrMain' }, inp,
            h('div', { class: 'row' }, h('small', {}, `${fmt(t.start)}–${fmt(t.end)}`), t.review?.length ? h('small', { class: 'warnTxt' }, ` check: ${t.review.join(', ')}`) : null),
            h('div', { class: 'row wrap' },
              h('button', { class: 'chip', onclick: nudge('start', -0.1) }, '⇤ −0.1'), h('button', { class: 'chip', onclick: nudge('start', 0.1) }, '⇤ +0.1'),
              h('button', { class: 'chip', onclick: nudge('end', -0.1) }, '⇥ −0.1'), h('button', { class: 'chip', onclick: nudge('end', 0.1) }, '⇥ +0.1'),
              h('button', { class: 'chip', title: 'Start this line at the playhead', onclick: () => { before(); const len = t.end - t.start; t.start = +editorPlayer.t.toFixed(2); t.end = +Math.min(D, t.start + len).toFixed(2); commit(); openPanel('lyricedit'); } }, '⌖ here'),
              h('button', { class: 'chip', onclick: () => { before(); splitLyric(t); commit('Line split'); openPanel('lyricedit'); } }, '✂ Split'),
              items[i + 1] ? h('button', { class: 'chip', onclick: () => { before(); mergeLyric(t, items[i + 1]); commit('Lines merged'); openPanel('lyricedit'); } }, '⊕ Merge ↓') : null,
              h('button', { class: 'chip', onclick: () => { before(); P.text = P.text.filter((x) => x !== t); commit('Line deleted'); openPanel('lyricedit'); } }, '🗑'),
              t.review?.length ? h('button', { class: 'chip', onclick: () => { before(); delete t.review; commit('Marked as checked'); openPanel('lyricedit'); } }, '✓ OK') : null)));
      };
      sheet(`✎ Edit lyrics (${items.length} lines)`, h('p', { class: 'hint' }, 'Fix any word, then nudge the start/end or set it at the playhead. Lines marked in red have words the AI was not sure about.'),
        h('div', { class: 'lyrList' }, ...items.map(row)),
        h('h4', {}, 'Whole song'),
        slider('Sync offset (all lines)', 0, -2, 2, 0.05, (v, final) => { if (!final) return; before(); for (const t of items) { t.start = +Math.max(0, t.start + v).toFixed(2); t.end = +Math.min(D, t.end + v).toFixed(2); } commit(`All lyrics moved ${v > 0 ? '+' : ''}${(+v).toFixed(2)} s`); openPanel('lyricedit'); }, (v) => `${(+v).toFixed(2)} s`),
        h('div', { class: 'row wrap' },
          h('button', { class: 'pill', onclick: () => tapSync(items) }, '🎯 Tap to sync (tap on each line)'),
          h('button', { class: 'pill ghost', onclick: () => { const on = (P.media[P.audio.find((a) => a.kind === 'music')?.media]?.analysis?.onsets) || []; const off = P.audio.find((a) => a.kind === 'music'); const shift = (off?.start || 0) - (off?.in || 0); before(); let n = 0; for (const t of items) { const near = on.map((o) => o + shift).filter((o) => Math.abs(o - t.start) <= 0.25).sort((a, b) => Math.abs(a - t.start) - Math.abs(b - t.start))[0]; if (near !== undefined) { const d = near - t.start; t.start = +near.toFixed(2); t.end = +Math.max(t.start + 0.3, t.end + d).toFixed(2); n++; } } commit(`${n} lines snapped to the vocal attacks`); openPanel('lyricedit'); } }, '🧲 Snap to vocal attacks'),
          h('button', { class: 'pill ghost', onclick: () => { before(); items.forEach((t, i) => { const nx = items[i + 1]; if (nx && nx.start - t.end < 1 && nx.start - t.end > 0.02) t.end = +(nx.start - 0.04).toFixed(2); }); commit('Small gaps closed: no flicker between lines'); openPanel('lyricedit'); } }, '⧓ Close small gaps'),
          h('button', { class: 'pill ghost', onclick: () => { before(); for (const t of items) t.text = balanceLines(t.text, P.aspect === '9:16' ? 18 : 32); commit('Long lines balanced on 2 rows'); openPanel('lyricedit'); } }, '⚖ Balance long lines')),
        h('div', { class: 'row wrap' }, h('button', { class: 'pill ghost', onclick: () => openPanel('lyrics') }, '← Lyric Studio'),
          h('button', { class: 'pill ghost', onclick: () => { before(); for (const t of items) delete t.review; commit('All lines marked as checked'); openPanel('lyricedit'); } }, '✓ All checked')));
      break;
    }
    case 'autocut': sheet('AutoCut: re-edit with a template', h('p', { class: 'hint' }, 'Keeps your media and song, rebuilds cuts/effects/text.'), grid(allTemplates().map((t) => tplCard(t, (x) => { closeSheet(); const media = Object.values(P.media); openTemplate(x, media); })), 'tplGrid small')); break;
    case 'ai': {
      const ta = h('input', { id: 'aiCmd', enterkeyhint: 'go', placeholder: 'e.g. faster cuts, black and white, add flash on drops, text "NEW SINGLE"', onkeydown: (e) => { if (e.key === 'Enter') aiCommand(ta.value); } });
      sheet(`AI team · ${llmLabel(pc)}`, h('div', { class: 'bots' }, ...BOTS.map((b) => h('button', { class: 'bot', onclick: () => runBot(b.id) }, h('i', {}, b.icon), h('b', {}, b.name), h('small', {}, b.job)))),
        h('h4', {}, 'Or tell the editor what to do'), ta, h('button', { class: 'pill red', onclick: () => aiCommand(ta.value) }, 'Apply'), h('p', { class: 'hint' }, 'Understands: faster/slower cuts, filter names, black and white, flash/shake/glitch on beats, slow motion, mute clips, louder/quieter music, add text "…", remove text, 16:9 / 9:16 / square, logo on/off, reframe.'), grid(['faster cuts', 'cyber look', 'flash on drops', 'shake on kicks', 'slow motion', 'black and white', 'add text "WAIT FOR IT"', 'square'].map((s) => opt(s, () => aiCommand(s))))); break;
    }
    case 'export': {
      const st = { res: P.res || 1080, fps: P.fps || 30, quality: 'high', loud: P.loudness ?? -14 };
      const chips = (arr, key) => h('div', { class: 'chips' }, ...arr.map(([v, n]) => h('button', { class: `chip${st[key] === v ? ' on' : ''}`, onclick: (e) => { st[key] = v; $$('.chip', e.target.parentNode).forEach((x) => x.classList.remove('on')); e.target.classList.add('on'); } }, n)));
      sheet('Export', h('h4', {}, 'Resolution'), chips([[720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']], 'res'), h('h4', {}, 'Frame rate'), chips([[24, '24'], [25, '25'], [30, '30'], [60, '60']], 'fps'), h('h4', {}, 'Quality'), chips([['medium', 'Smaller file'], ['high', 'High'], ['max', 'Max']], 'quality'), h('h4', {}, 'Loudness'), chips([[-14, '-14 LUFS (YouTube/Spotify)'], [-9, '-9 LUFS (loud reels)'], [0, 'Keep as is']], 'loud'),
        h('p', { class: 'hint' }, `${P.aspect} · ${fmt(layout(P).duration)} · ${frameSize(P.aspect, st.res).join('×')}`), h('button', { class: 'pill red wide stickyGo', onclick: () => { P.res = st.res; P.fps = st.fps; P.loudness = st.loud; doExport(st); } }, '⇩ Export video'),
        h('div', { class: 'row' }, h('button', { class: 'pill ghost', onclick: () => exportCover(st.res) }, '🖼 Cover image (this frame, full res)'), h('button', { class: 'pill ghost', onclick: () => exportWav() }, '🎚 Audio only (.wav, mastered)')),
        h('p', { class: 'hint' }, 'Finish on the PC: DaVinci Resolve, Premiere, Final Cut and Kdenlive open these (File → Import → Timeline). Every sound track comes with it; relink to your original clips.'),
        h('div', { class: 'row' }, ...[['otio', 'DaVinci / Premiere (.otio)'], ['fcpxml', 'Final Cut / Resolve (.fcpxml)'], ['edl', 'Any editor (.edl)']].map(([k, label]) => h('button', { class: 'pill ghost', onclick: async () => {
          const { toOTIO, toEDL, toFCPXML } = await import('./interop.js'); const [fw, fh] = frameSize(P.aspect, P.res || 1080); const text = k === 'otio' ? JSON.stringify(toOTIO(P), null, 1) : k === 'fcpxml' ? toFCPXML(P, { w: fw, h: fh }) : toEDL(P);
          const saved = await saveVideo(new Blob([text], { type: k === 'otio' ? 'application/json' : k === 'fcpxml' ? 'application/xml' : 'text/plain' }), `${P.name || getBrand().name || 'Video'}.${k}`); toast(`Timeline saved: ${saved.where}`, 5000); } }, label))));
      break;
    }
    default: break;
  }
}
function botApi() {
  return { P, before, commit, openPanel, toast, pc, templates: allTemplates(), doExport, runBot, resize: sizePreview,
    reframe: reframeAI,
    setFilter: (id) => { before(); P.filter = { id, amt: 1 }; commit(`Look: ${LOOKS.find((l) => l.id === id)?.name || id}`); },
    setHook: (text) => { before(); const cur = P.text.find((t) => t.start < 1.5 && !/lyric|marquee/.test(t.style)); if (cur) cur.text = text; else P.text.push({ id: uid('t'), text, style: 'hook', start: 0, end: Math.min(layout(P).duration, 2.8), x: 0.5, y: 0.33, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' } }); commit('Hook set'); },
    reEdit: (id) => { const t = allTemplates().find((x) => x.id === id); const media = Object.values(P.media); const song = media.find((m) => m.kind === 'audio') || null;
      const lyrics = P.text.filter((x) => /lyric/.test(x.style)).sort((a, b) => a.start - b.start).map((x) => x.text);
      busy('Director is re-editing', null, t.name); setTimeout(async () => { try { const np = autoEdit({ template: t, media, song, lyrics: lyrics.length ? lyrics : null, name: P.name, ...(await editOpts(t)) }); np.id = P.id; if (localStorage.getItem('autoFix') !== 'off') await preflight(np).catch(() => null); before(); P = np; await store.saveProject(P); busy(false); sizePreview(); commit(`${P.video.length} cuts in phases · ${P.effects.length} effects`); } catch (e) { busy(false); toast(e.message); } }, 30); },
  };
}
async function runBot(id) {
  const b = findBot(id); busy(`${b.name} is thinking`, null, llmLabel(pc));
  let out; try { out = await b.run(botApi()); } catch (e) { busy(false); return toast(e.message); }
  busy(false);
  sheet(`${b.icon} ${b.name}`, ...out.say.map((l) => h('p', { class: 'botsay' }, l)), h('div', { class: 'opts' }, ...out.actions.map((a) => h('button', { class: 'opt', onclick: async () => { await a.run(); } }, a.label))), h('button', { class: 'pill ghost', onclick: () => openPanel('ai') }, '‹ AI team'));
}
function addPro(pre) { before(); const t = editorPlayer.t, D = layout(P).duration; const it = proTitleItem(pre, { start: +t.toFixed(3), end: +Math.min(D, t + 4).toFixed(3), text: pre.text === 'YOUR TITLE' ? 'YOUR TITLE' : brandText(pre.text), sub: brandText(pre.sub), uid }); P.text.push(it); sel = { type: 'text', id: it.id }; commit(`🎬 ${pre.name || 'Pro title'}: tap ✎ Edit to change the words`); }
function addTextTemplate(tp) { before(); const t = editorPlayer.t, D = layout(P).duration; const z = SAFE_BOX(P.aspect); const it = { id: uid('t'), text: brandText(tp.text), style: tp.style, start: +t.toFixed(3), end: +Math.min(D, t + tp.len).toFixed(3), x: tp.x ?? 0.5, y: Math.min(z.y1, Math.max(z.y0, tp.y)), scale: 1, rot: 0, anim: { ...tp.anim } }; P.text.push(it); sel = { type: 'text', id: it.id }; commit(`${tp.name}: tap Edit to change the words`); }
function addText(style, text) { before(); const t = editorPlayer.t, D = layout(P).duration; const it = { id: uid('t'), text: brandText(text), style, start: +t.toFixed(3), end: +Math.min(D, t + 3).toFixed(3), x: 0.5, y: 0.45, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' }, fresh: true }; P.text.push(it); sel = { type: 'text', id: it.id }; commit(); openPanel('textedit'); setTimeout(() => $('#sheetBody .textEdit')?.focus(), 60); }
function cycleGuides() { const order = ['off', 'tiktok', 'reels', 'shorts']; const cur = editorPlayer.guides || 'off'; const nx = order[(order.indexOf(cur) + 1) % order.length]; editorPlayer.guides = nx === 'off' ? null : nx; localStorage.setItem('guides', nx); editorPlayer.draw(); toast(nx === 'off' ? 'Guides off' : `Safe zone + thirds: ${PLATFORM_UI[nx].name} buttons shown in red (never exported)`); }
async function addOverlay(m0 = null) {
  let m = m0; if (!m) { const { media } = await importWithUi(await pickFiles('visual', false)); m = media[0]; if (!m) return; P.media[m.id] = m; }
  const t = editorPlayer.t, D = layout(P).duration; const len = m.kind === 'video' ? Math.min(m.duration || 3, Math.max(0.5, D - t)) : Math.min(3, Math.max(0.5, D - t));
  const hasSong = P.audio.some((a) => a.kind === 'music' && !a.mute);
  if (m.kind === 'image') await editorPlayer.image(m.id);
  addSticker({ kind: m.kind, media: m.id, in: 0, speed: 1, vol: hasSong ? 0 : 1, scale: 0.5, x: 0.68, y: 0.32, end: +(t + len).toFixed(3), anim: { in: 'zoom', out: 'fade' } });
  await editorPlayer.prepare(); toast(m.kind === 'video' ? 'Overlay added: drag it on the video, pinch to resize' : 'Photo overlay added');
}
async function autoKey(it) {
  const src = it.kind === 'video' ? editorPlayer.els.get(`${it.media}#p${it.id}`) : editorPlayer.images.get(it.media); if (!src) return toast('Play to the overlay first');
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 64, 36);
  const acc = [0, 0, 0]; let n = 0; for (const [px, py] of [[0, 0], [56, 0], [0, 28], [56, 28]]) { const d = x.getImageData(px, py, 8, 8).data; for (let i = 0; i < d.length; i += 4) { acc[0] += d[i]; acc[1] += d[i + 1]; acc[2] += d[i + 2]; n++; } }
  before(); it.chroma = { ...(it.chroma || { sim: 0.4, smooth: 0.1, spill: 0.5 }), on: true, color: acc.map((v) => +(v / n / 255).toFixed(3)) }; commit('Background colour picked from the corners'); openPanel('chroma');
}
function layerToMain() {
  const s = item(); if (!s || !isLayer(s)) return; const m = P.media[s.media]; before();
  const idx = P.video.length ? clipIndexAtPlayhead() + 1 : 0; addMediaToProject(P, [m], idx);
  const c = P.video[idx]; if (c && m.kind === 'video') { c.in = s.in || 0; c.out = Math.min(m.duration, c.in + (s.end - s.start) * (s.speed || 1)); }
  P.stickers.splice(P.stickers.indexOf(s), 1); sel = null; commit('Moved to the main track');
}
const statCache = new Map();
async function clipStats(c) {
  const m = P.media[c.media]; if (!m) return null; const key = `${m.id}`; if (statCache.has(key)) return statCache.get(key);
  let st = null;
  try {
    if (m.kind === 'image') st = frameStats(await createImageBitmap(await getBlob(m.id)));
    else { const urls = (m.thumbs || []).slice(0, 6); const imgs = await Promise.all(urls.map((u) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; }))); st = mergeStats(imgs.filter(Boolean).map(frameStats)); }
  } catch { st = null; }
  statCache.set(key, st); return st;
}
async function autoEnhanceClip(all = false) {
  const list = all ? P.video : [item()]; let n = 0; before();
  for (const c of list) { const adj = autoEnhance(await clipStats(c)); if (adj) { c.adj = { ...(c.adj || {}), ...adj }; n++; } }
  commit(n ? (all ? `Auto-enhanced ${n} clips` : 'Auto-enhanced: exposure, contrast, white balance (fine-tune in Adjust)') : 'Could not read the frames');
}
async function matchAll(ref) { const rs = await clipStats(ref); if (!rs) return toast('Could not read the frames'); before(); let n = 0; for (const c of P.video) { if (c === ref) continue; const adj = matchTo(await clipStats(c), rs); if (adj) { c.adj = { ...(c.adj || {}), ...adj }; n++; } } commit(`${n} clips matched to clip #${P.video.indexOf(ref) + 1}`); closeSheet(); }
function tapSync(items) {
  if (!items.length) return; let i = 0; const D = layout(P).duration; before();
  const info = h('p', { class: 'hint' }, `Line 1/${items.length}: "${items[0].text}"`);
  const big = h('button', { class: 'pill red big', onclick: () => { const t = +editorPlayer.t.toFixed(2); if (i > 0) items[i - 1].end = +Math.max(items[i - 1].start + 0.25, t - 0.04).toFixed(2); const len = items[i].end - items[i].start; items[i].start = t; items[i].end = +Math.min(D, t + Math.max(0.6, len)).toFixed(2); delete items[i].wt; i++; editorPlayer.draw(); if (i >= items.length) { editorPlayer.pause(); commit(`All ${items.length} lines synced by tap`); openPanel('lyricedit'); return; } info.textContent = `Line ${i + 1}/${items.length}: "${items[i].text}"`; } }, 'TAP when this line starts');
  sheet('🎯 Tap to sync', h('p', { class: 'hint' }, 'The song plays from 2 s before the first line. Tap the big button the moment each line starts singing. Exact, no AI needed.'), info, big,
    h('button', { class: 'pill ghost', onclick: () => { editorPlayer.pause(); commit('Tap sync stopped'); openPanel('lyricedit'); } }, 'Stop'));
  editorPlayer.seek(Math.max(0, items[0].start - 2)); editorPlayer.play();
}
function splitAudio() {
  const a = item(); const t = editorPlayer.t; const len = (a.out ?? 1e9) - (a.in || 0); if (t <= a.start + 0.1 || t >= a.start + len - 0.1) return toast('Move the playhead inside the sound');
  before(); const cut = (a.in || 0) + (t - a.start); const b = { ...structuredClone(a), id: uid('a'), start: +t.toFixed(3), in: cut, fadeIn: 0 }; a.out = cut; a.fadeOut = 0;
  P.audio.splice(P.audio.indexOf(a) + 1, 0, b); sel = { type: 'audio', id: b.id }; commit('Sound split');
}
/** A model that downloads once could not be fetched: say why in plain words, offer Retry and a way to carry on. */
function modelOffline(what, retry, others = []) {
  const online = navigator.onLine !== false;
  sheet(`${what} needs a one-time download`,
    h('p', {}, online ? 'The speech model (about 75 MB) could not be downloaded right now. It downloads once, then works offline forever.' : 'You are offline. The speech model (about 75 MB) downloads once, then works offline forever.'),
    h('p', { class: 'hint' }, 'Tip: connect to Wi-Fi, then tap Retry. Your edit is saved and nothing is lost.'),
    h('div', { class: 'row' }, h('button', { class: 'pill red', onclick: () => { closeSheet(); retry(); } }, '↻ Retry'), ...others.map(([n, f]) => h('button', { class: 'pill ghost', onclick: () => { closeSheet(); f(); } }, n))));
}
/** AI noise removal (GTCRN): wind, hum, crowd, fans out of a voice. A clip's sound becomes a cleaned voice
 *  track lined up under it (the clip is muted); a voice track is cleaned in place. Undo brings it back. */
const nrButton = (it) => { const m = it && P.media[it.media]; const ok = m && ((m.kind === 'video' && m.hasAudio !== false) || (m.kind === 'audio' && it.kind !== 'music')); return ok ? h('button', { class: 'pill', onclick: () => removeNoiseFlow(it) }, it.denoised || it.cleanVoice ? '🧹 Cleaned ✓ (run again)' : '🧹 AI noise removal (voice)') : null; };
async function removeNoiseFlow(it = item()) {
  const m = it && P.media[it.media]; if (!m) return null; const isClip = P.video.includes(it);
  busy('Removing background noise', null, 'AI voice cleanup · on the phone');
  try {
    const { denoiseBuffer, wavBlob } = await import('./denoise.js');
    const from = it.in || 0, to = it.out ?? m.duration, buf = await audioBuffer(m.id), clean = await denoiseBuffer(buf, { from, to });
    const file = new File([wavBlob(clean)], `${(m.name || 'voice').replace(/\.[^.]+$/, '')}-clean.wav`, { type: 'audio/wav' });
    const { media } = await importWithUi([file]); const nm = media[0]; if (!nm) throw new Error('the cleaned voice could not be read back');
    before(); P.media[nm.id] = nm;
    if (isClip) { const L = layout(P), i = P.video.indexOf(it); const a = { id: uid('a'), kind: 'voice', media: nm.id, name: `${m.name || 'clip'} (clean voice)`, start: +L.starts[i].toFixed(3), in: 0, out: nm.duration, vol: it.vol || 1, denoised: true }; P.audio.push(a); it.cleanVoice = a.id; it.vol = 0; if ((it.speed || 1) !== 1) toast('Note: the cleaned voice plays at normal speed'); }
    else { it.media = nm.id; it.in = 0; it.out = nm.duration; it.denoised = true; }
    await editorPlayer.prepare(); commit(isClip ? 'Noise removed: clean voice on its own track (clip muted)' : 'Noise removed'); return nm;
  } catch (e) { busy(false); toast(`Noise removal failed: ${e.message}`, 6000); return null; }
}
function extractAudio() {
  const c = item(), m = P.media[c.media]; if (!m || m.kind !== 'video' || m.hasAudio === false) return toast('This clip has no sound');
  const L = layout(P), i = P.video.indexOf(c); before();
  P.audio.push({ id: uid('a'), kind: 'voice', media: c.media, name: `${m.name || 'clip'} (sound)`, start: +L.starts[i].toFixed(3), in: c.in, out: c.in + (c.out - c.in), vol: c.vol || 1 });
  if ((c.speed || 1) !== 1) toast('Note: the extracted sound plays at normal speed');
  c.vol = 0; commit('Sound extracted to its own track (the clip is muted)');
}
let lookClip = null;
const LOOK_KEYS = ['filter', 'adj', 'fx', 'anim', 'zoom', 'transition', 'fit', 'bg', 'chroma', 'blend', 'mask'];
function copyLook() { const it = item(); lookClip = Object.fromEntries(LOOK_KEYS.filter((k) => it[k] !== undefined).map((k) => [k, structuredClone(it[k])])); toast('Look copied: filter, adjust, effects, animation, transition'); }
function pasteLook(all = false) {
  if (!lookClip) return toast('Copy a look first'); before();
  const targets = all ? (sel.type === 'clip' ? P.video : P.stickers.filter(isLayer)) : [item()];
  for (const t of targets) for (const [k, v] of Object.entries(lookClip)) if (sel.type === 'clip' || !['transition', 'zoom', 'fit'].includes(k)) t[k] = structuredClone(v);
  commit(all ? `Look pasted on ${targets.length} items` : 'Look pasted');
}
function addSticker(o) { before(); const t = editorPlayer.t, D = layout(P).duration; const s = { id: uid('s'), start: +t.toFixed(3), end: +Math.min(D, t + 3).toFixed(3), x: 0.5, y: 0.5, scale: 0.25, rot: 0, opacity: 1, anim: { in: 'pop', out: 'fade' }, ...o }; if (s.kind === 'logo') { s.start = 0; s.end = D; s.x = 0.84; s.y = 0.93; s.scale = 0.22; s.opacity = 0.85; } P.stickers.push(s); sel = { type: 'sticker', id: s.id }; commit(); }
/** CapCut-style "cutout" of the frame under the playhead: the main object becomes a sticker you can move. */
async function cutOutFrame() {
  if (!P.video.length) return toast('Add a clip first');
  closeSheet(); busy('Cutting out the main object in this frame (AI, on device)');
  try {
    // the clean picture (the GL layer, before texts and stickers are drawn on top), copied in the same task as the draw
    editorPlayer.pause(); editorPlayer.draw(editorPlayer.t); const g = editorPlayer.glc, snap = document.createElement('canvas'); snap.width = g.width; snap.height = g.height; snap.getContext('2d').drawImage(g, 0, 0);
    const { cutOutObject } = await import('./objcut.js'); const png = await cutOutObject(snap);
    const { media } = await importWithUi([new File([png], 'frame-cutout.png', { type: 'image/png' })]); if (!media[0]) return;
    P.media[media[0].id] = media[0]; await editorPlayer.image(media[0].id); addSticker({ kind: 'image', media: media[0].id, scale: 1, cutout: true });
    toast('Cut-out added as a sticker: drag it, resize it, animate it', 5000);
  } catch (e) { toast(`Cut-out failed: ${e.message}`, 6000); } finally { busy(false); }
}
async function addImageSticker(cutout = false) {
  const files = await pickFiles('image', false); if (!files[0]) return; let f = files[0];
  if (cutout === 'object') { busy('Cutting out the main object (AI, on device)'); try { const { cutOutObject } = await import('./objcut.js'); f = new File([await cutOutObject(f)], 'cutout.png', { type: 'image/png' }); } catch (e) { busy(false); return toast(`Cut-out failed: ${e.message}`); } busy(false); }
  if (cutout === true) { busy('Cutting out the person (AI, on device)'); try { const { removeBackground } = await import('./ai.js'); f = new File([await removeBackground(f)], 'cutout.png', { type: 'image/png' }); } catch (e) { busy(false); return toast(`Cut-out failed: ${e.message}`); } busy(false); }
  const { media } = await importWithUi([f]); if (!media[0]) return; P.media[media[0].id] = media[0]; await editorPlayer.image(media[0].id); addSticker({ kind: 'image', media: media[0].id, scale: 0.45 });
}
function beatFx(type) {
  const b = P.beats || {}; let times = type === 'punch' ? b.downbeats : b.beats; if (!times?.length) return toast('Add a song first (beats come from the music)');
  if (type === 'shake') times = times.filter((_, i) => i % 2 === 0); if (type === 'flash') times = (b.downbeats || []).filter((_, i) => i % 4 === 0);
  if (type === 'rgb') times = times.filter((_, i) => i % 2 === 1);
  before(); const D = layout(P).duration; for (const t of times) if (t < D) P.effects.push({ id: uid('e'), type, start: +t.toFixed(3), end: +(t + (type === 'flash' ? 0.35 : 0.22)).toFixed(3), amount: 0.9 });
  commit(`${times.length} ${type} effects on the beat`);
}
function snapCutsToBeats() {
  const beats = P.beats?.beats || []; if (beats.length < 2) return; const L = layout(P);
  P.video.forEach((c, i) => { if (i === P.video.length - 1) return; const end = L.starts[i] + clipDur(c); const nb = beats.reduce((a, b) => (Math.abs(b - end) < Math.abs(a - end) ? b : a)); const d = (nb - end) * c.speed; const m = P.media[c.media]; c.out = clamp(c.out + d, c.in + 0.1, m.kind === 'image' ? 600 : m.duration); });
}
/** Lyric detection on the phone: Whisper hears the song, optional sheet alignment, lines onto the timeline. */
/** Auto captions from what people SAY in the clips (and voice tracks): the song and sound effects are
 *  left out, the timeline's spoken sound is mixed exactly as it plays (trims, speed, volume), then
 *  transcribed with word timings into editable caption lines. */
async function speechCaptionsFlow({ model, lang, asr } = {}) {
  const spoken = P.video.some((c) => (c.vol ?? 1) > 0 && P.media[c.media]?.kind === 'video' && P.media[c.media]?.hasAudio !== false) || P.audio.some((a) => a.kind === 'voice' && !a.mute);
  if (!spoken) return toast('No spoken sound: the clips are muted or silent. Turn the clip volume up (🔊 Volume) or add a voice track.', 6000);
  closeSheet(); const L = await import('./lyricsai.js'); const len = layout(P).duration;
  const ac = new AbortController(); busyAbort = ac;
  try {
    busy('Auto captions', 0, 'Mixing the spoken sound', true); busyAbort = ac;
    const voiceOnly = { ...P, audio: P.audio.filter((a) => a.kind === 'voice'), stickers: P.stickers, duck: null, loudness: -16 };
    const mix = await mixAudio(voiceOnly, len);
    const r = await L.detectLyrics(wavOf(mix), { model, lang, from: 0, to: len, asr: asr || window.__bd316asr, signal: ac.signal, onProgress: (f, txt) => { busy('Auto captions', f, txt, true); busyAbort = ac; } });
    if (!r.words?.length) { busy(false); return toast('No words heard. Type the captions with ＋ Add text, or try a bigger model in Lyrics → Settings.', 6000); }
    before(); const items = L.lyricTextItems(L.wordsToLines(r.words), { style: 'subtitle', offset: 0, len, uid });
    for (const it of items) { delete it.lyric; it.speech = true; it.y = 0.8; it.anim = { in: 'words', out: 'fade', loop: 'none' }; }
    P.text = P.text.filter((t) => !t.speech); P.text.push(...items);
    busy(false); commit(`💬 ${items.length} caption lines from the speech · tap one to fix a word`); toast(`💬 ${items.length} caption lines added from the speech. Double-tap any line to fix it.`, 6000);
    return { lines: items.length };
  } catch (e) {
    busy(false); if (e.message === 'Cancelled') { toast('Auto captions cancelled'); return { error: e.message }; }
    if (/fetch|network|Failed to load|404|403|stalled/i.test(e.message)) modelOffline('Auto captions', () => speechCaptionsFlow(), [['✍ Type captions myself', () => addText('subtitle', 'Caption')]]); else toast(`Auto captions failed: ${e.message}`, 6000);
    return { error: e.message };
  }
  finally { busyAbort = null; }
}
async function detectLyricsFlow({ sheet: sheetLines = [], model, lang, reuse = false, asr } = {}) {
  const music = P.audio.find((x) => x.kind === 'music'); const song = music && P.media[music.media];
  if (!song) return speechCaptionsFlow({ model, lang, asr });
  closeSheet(); const L = await import('./lyricsai.js');
  try {
    let words = reuse ? P.lyricWords : null;
    if (!words?.length) {
      const ac = new AbortController(); busy('Lyric detection', 0, 'Getting ready', true); busyAbort = ac;
      const r = await L.detectLyrics(await getBlob(song.id), { model, lang, from: music.in || 0, to: music.out ?? song.duration, asr: asr || window.__bd316asr, signal: ac.signal, onProgress: (f, txt) => { busy('Lyric detection', f, txt, true); busyAbort = ac; } });
      words = r.words; P.lyricWords = words;
    }
    if (!words.length) { busy(false); return toast('No sung words found. Paste the lyrics and use Tap to time or Place on the beat.', 6000); }
    // song time -> timeline time
    const off = (music.in || 0) - (music.start || 0), len = layout(P).duration;
    let lines, fixed = 0;
    if (sheetLines.length) { const a = L.alignSheet(sheetLines, words, { songLen: song.duration }); lines = a.lines; fixed = a.fixed; P.lyricSheet = sheetLines.join('\n'); }
    else lines = L.wordsToLines(words);
    before(); const style = P.text.find(isLyric)?.style || (P.template?.startsWith('lf-') ? 'bd-lyric' : 'lyric');
    P.text = P.text.filter((t) => !isLyric(t)); P.text.push(...L.lyricTextItems(lines, { style, offset: off, len, uid }));
    busy(false); commit(); const n = P.text.filter(isLyric).length, rev = P.text.filter((t) => isLyric(t) && t.review?.length).length;
    toast(`🎤 ${n} lyric lines timed${sheetLines.length ? ` to your text (${fixed} misheard word${fixed === 1 ? '' : 's'} replaced)` : ''}${rev ? ` · ${rev} to check in ✎ Edit lyrics` : ''}`, 6000);
    return { lines: n, review: rev, fixed };
  } catch (e) {
    busy(false); if (e.message === 'Cancelled') { toast('Lyric detection cancelled'); return null; } const net = /fetch|network|Failed to load|404|403|stalled/i.test(e.message);
    if (net) modelOffline('Lyric detection', () => detectLyricsFlow(), [['🎵 Time lyrics by tapping', () => openPanel('lyrics')]]); else toast(`Lyric detection: ${e.message}`, 7000);
    return null;
  }
}
function splitLyric(t) {
  const w = t.text.split(/\s+/); if (w.length < 2) return; const k = Math.ceil(w.length / 2);
  const cut = t.wt?.[k] != null ? t.start + t.wt[k] : t.start + (t.end - t.start) * (k / w.length);
  const b = { ...t, id: uid('t'), text: w.slice(k).join(' '), start: +cut.toFixed(3), wt: t.wt ? t.wt.slice(k).map((x) => +(x - (cut - t.start)).toFixed(3)) : undefined };
  t.text = w.slice(0, k).join(' '); t.end = +Math.max(t.start + 0.2, cut - 0.02).toFixed(3); if (t.wt) t.wt = t.wt.slice(0, k);
  P.text.splice(P.text.indexOf(t) + 1, 0, b);
}
function mergeLyric(a, b) {
  a.wt = a.wt && b.wt ? [...a.wt, ...b.wt.map((x) => +(x + b.start - a.start).toFixed(3))] : undefined;
  a.text = `${a.text} ${b.text}`; a.end = b.end; a.review = [...(a.review || []), ...(b.review || [])]; if (!a.review.length) delete a.review;
  P.text = P.text.filter((x) => x !== b);
}
async function autoCaptionsPC() { toast('Auto captions run on the PC worker (Whisper): open PC Pro AI with the same media. On-phone captions: paste lyrics here.', 6000); }
function aiCommand(s) {
  const raw = (s || '').trim(); s = raw.toLowerCase(); if (!s) return; before(); const done = [];
  const m = /["“](.+?)["”]/.exec(raw); // keep the user's capitals in quoted text
  if (/faster|more cuts|quicker/.test(s)) { const nv = []; for (const c of P.video) { const d = c.out - c.in; if (d / c.speed > 1.2) { const a = { ...structuredClone(c), id: uid('c'), out: c.in + d / 2 }; c.in = c.in + d / 2; nv.push(a, c); } else nv.push(c); } P.video = nv; done.push('faster cuts'); }
  if (/slow ?mo|slow motion/.test(s)) { const c = target() || P.video[clipIndexAtPlayhead()]; if (c) { c.speed = 0.5; done.push('slow motion'); } }
  for (const l of LOOKS) if (s.includes(l.name.toLowerCase()) || s.includes(l.id.replace('-', ' ')) || (l.id === 'cyber' && /cyber/.test(s))) { P.filter = { id: l.id, amt: 1 }; done.push(`${l.name} look`); break; }
  if (/black and white|b&w|monochrome/.test(s)) { P.filter = { id: 'bw', amt: 1 }; done.push('black & white'); }
  for (const [k, n] of [['flash', 'flash'], ['shake', 'shake'], ['glitch', 'rgb'], ['rgb', 'rgb'], ['punch', 'punch'], ['zoom', 'punch']]) if (new RegExp(`${k}`).test(s) && /beat|drop|kick|snare|chorus/.test(s)) { beatFx(n); done.push(`${n} on beats`); break; }
  if (/mute (the )?clips|no clip sound/.test(s)) { for (const c of P.video) c.vol = 0; done.push('clips muted'); }
  if (/louder music|music up/.test(s)) { for (const a of P.audio) if (a.kind === 'music') a.vol = Math.min(2, (a.vol ?? 1) * 1.4); done.push('music louder'); }
  if (/quieter music|music down/.test(s)) { for (const a of P.audio) if (a.kind === 'music') a.vol = (a.vol ?? 1) * 0.7; done.push('music quieter'); }
  if (/remove (all )?text/.test(s)) { P.text = []; done.push('text removed'); }
  if (m && /text|title|hook|caption|write/.test(s)) { const t = editorPlayer.t; P.text.push({ id: uid('t'), text: m[1], style: /title/.test(s) ? 'title' : 'hook', start: t, end: Math.min(layout(P).duration, t + 3), x: 0.5, y: 0.4, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade' } }); done.push(`text "${m[1]}"`); }
  if (/16:9|landscape|youtube/.test(s)) { P.aspect = '16:9'; done.push('16:9'); } else if (/9:16|vertical|reel|tiktok/.test(s)) { P.aspect = '9:16'; done.push('9:16'); } else if (/square|1:1/.test(s)) { P.aspect = '1:1'; done.push('1:1'); }
  if (/logo off|no logo|remove logo/.test(s)) { P.stickers = P.stickers.filter((x) => x.kind !== 'logo'); P.noLogo = true; done.push('logo off'); } else if (/logo/.test(s)) { addSticker({ kind: 'logo', ...logoSrc() }); done.push('logo on'); }
  if (/4k/.test(s)) { P.res = 2160; done.push('4K export'); }
  if (/enhance|fix (the )?colou?r|auto ?colou?r/.test(s) && !/voice/.test(s)) { done.push('auto-enhance'); }
  const layers = P.stickers.filter(isLayer); const lay = sel?.type === 'sticker' && isLayer(item()) ? [item()] : layers;
  if (/green ?screen|chroma|remove (the )?(green|blue)/.test(s) && lay.length) { const blue = /blue/.test(s); for (const x of lay) x.chroma = { on: true, color: blue ? [0, 0.28, 1] : [0, 1, 0], sim: 0.4, smooth: 0.1, spill: 0.5 }; done.push(`${blue ? 'blue' : 'green'} screen removed`); }
  for (const [k, n] of [['circle', 'circle'], ['heart', 'heart'], ['star', 'star'], ['rounded', 'round']]) if (new RegExp(`${k} mask|mask.*${k}`).test(s) && lay.length) { for (const x of lay) x.mask = { ...(x.mask || {}), shape: n, size: 1, feather: /soft|feather/.test(s) ? 0.3 : 0 }; done.push(`${k} mask`); break; }
  for (const [n, b] of BLENDS) if (n !== 'source-over' && new RegExp(`blend.*${b.toLowerCase()}|${b.toLowerCase()} blend`).test(s) && lay.length) { for (const x of lay) x.blend = n; done.push(`${b} blend`); break; }
  const afxWord = [['voice', /enhance (the )?voice|voice enhance|clean (up )?(the )?voice|studio voice/], ['hall', /reverb|hall|cathedral/], ['echo', /echo/], ['phone', /phone (call|voice)/], ['muffled', /muffled|next room|underwater/], ['radio', /radio/], ['bass', /bass boost|more bass/], ['lofi', /lo-?fi/]].find(([, re]) => re.test(s));
  if (afxWord) { const tgt = sel?.type === 'audio' ? [item()] : P.audio.filter((a) => (afxWord[0] === 'voice' ? a.kind === 'voice' : a.kind === 'music')); for (const a of tgt) a.afx = { ...(a.afx || {}), preset: afxWord[0] }; if (tgt.length) done.push(`${afxWord[0]} sound on ${tgt.length} track(s)`); }
  const wantsNr = /remove (the )?(background )?noise|denoise|noise (removal|reduction)|clean (up )?(the )?(audio|sound)|remove (the )?wind|remove hum/.test(s);
  if (/duck|music (down|lower) (under|when)/.test(s)) { P.duck = { on: true, level: 0.3 }; done.push('auto-ducking'); }
  if (/close ?up|zoom (in )?on (the )?face/.test(s)) { P.frameComp = 'closeup'; done.push('close-up framing'); } else if (/rule of thirds|thirds/.test(s)) { P.frameComp = 'thirds'; done.push('rule-of-thirds framing'); } else if (/center|centre/.test(s) && /subject|face|singer|person/.test(s)) { P.frameComp = 'center'; done.push('centred framing'); }
  if (/freeze/.test(s)) { const id = freezeAt(P, editorPlayer.t); if (id) done.push('freeze frame'); }
  if (/reverse|backwards/.test(s)) { const c = target() || P.video[clipIndexAtPlayhead()]; if (c && P.media[c.media]?.kind === 'video') { c.reverse = true; done.push('clip reversed'); } }
  if (/safe zone|guides/.test(s)) { editorPlayer.guides = 'tiktok'; done.push('safe-zone guides'); }
  // v9 camera moves by name ("crash zoom", "orbit left", "handheld on all clips", "fpv")
  const camMove = CAMERA_MOVES.filter((z) => z !== 'none').sort((x, y) => y.length - x.length).find((z) => s.includes(z.replace('-', ' ')) || s.includes(z) || (z === 'orbit-left' && /\borbit\b/.test(s) && !/right/.test(s)) || (z === 'whip-right' && /\bwhip\b/.test(s) && !/left/.test(s)));
  if (camMove && !/(beat|drop|kick|snare)/.test(s.replace(/crash zoom|beat-bounce|beat bounce/g, ''))) { const tg = /every|all clips|each clip|whole video/.test(s) ? P.video : [target() || P.video[clipIndexAtPlayhead()]].filter(Boolean); for (const c of tg) c.zoom = camMove; if (tg.length) done.push(`camera move ${camMove}${tg.length > 1 ? ` on ${tg.length} clips` : ''}`); }
  const wantsCut = /cut ?out|remove (the )?background|isolate/.test(s) && !/green|blue|chroma/.test(s);
  if (!done.length && (wantsCut || wantsNr)) { hist.undo(P); return wantsNr ? removeNoiseFlow(target() || P.video[clipIndexAtPlayhead()]) : cutOutFrame(); }
  if (!done.length) { hist.undo(P); return toast('Not understood yet: try the examples below'); }
  if (/enhance|fix (the )?colou?r|auto ?colou?r/.test(s) && !afxWord) { commit(`AI: ${done.join(', ')}`); return autoEnhanceClip(true); }
  sizePreview(); commit(`AI: ${done.join(', ')}`); if (wantsCut) cutOutFrame(); if (wantsNr) removeNoiseFlow(target() || P.video[clipIndexAtPlayhead()]);
}

// filter previews: render the current frame through every look in a tiny compositor
let thumbComp = null;
async function filterThumbs(looks) {
  const out = {}; const src = view; if (!src.width) return out;
  if (!thumbComp) { const cv = document.createElement('canvas'); thumbComp = new Compositor(cv); }
  const [w, h2] = P.aspect === '16:9' ? [112, 63] : [72, 128]; thumbComp.resize(w, h2);
  for (const l of looks) { thumbComp.clear(null); thumbComp.drawSource(src, { lut: l.id, lutAmt: 1 }, null); out[l.id] = thumbComp.canvas.toDataURL('image/jpeg', 0.7); }
  return out;
}

// ---------- export ----------
async function exportCover(res) {
  const [W, H] = frameSize(P.aspect, res); const g0 = editorPlayer.guides; editorPlayer.guides = null; busy('Rendering the cover');
  try { editorPlayer.setSize(W, H); editorPlayer.draw(); const blob = await new Promise((ok) => editorPlayer.out.toBlob(ok, 'image/jpeg', 0.94)); const saved = await saveVideo(blob, `${P.name || getBrand().name || 'Video'}-cover.jpg`); toast(`Cover saved: ${saved.where}`, 5000); }
  catch (e) { toast(`Cover failed: ${e.message}`); }
  finally { editorPlayer.guides = g0; sizePreview(); busy(false); }
}
function wavOf(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate; const dv = new DataView(new ArrayBuffer(44 + n * ch * 2)); const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c)); let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([dv.buffer], { type: 'audio/wav' });
}
async function exportWav() {
  busy('Mixing and mastering the sound'); try { const mix = await mixAudio(P, layout(P).duration, (x) => busy(x)); const saved = await saveVideo(wavOf(mix), `${P.name || getBrand().name || 'Video'}-mix.wav`); toast(`Mix saved: ${saved.where}`, 5000); }
  catch (e) { toast(`Audio export failed: ${e.message}`); } finally { busy(false); }
}
async function doExport(st) {
  closeSheet(); editorPlayer.pause();
  let qaR = null;
  if (localStorage.getItem('autoFix') !== 'off') {
    busy('QA army is checking the edit', null, 'colour · spelling · edit mistakes · sound · viral rules');
    before(); const r = await preflight(P); qaR = r;
    if (r.fixed.length) { P.updated = Date.now(); await editorPlayer.prepare(); renderAll(); toast(`🛡 QA army fixed ${r.fixed.length}: ${[...new Set(r.fixed.map((x) => x.name))].join(', ')} · score ${r.score}/100 (Undo reverts)`, 6000); }
  }
  await store.saveProject(P);
  const ac = new AbortController(); busyAbort = ac;
  busy('Exporting', 0, '', true);
  try {
    const luts = pcLuts.filter((l) => usesLut(l.id));
    const lutTexts = []; for (const l of luts) { if (l.text) lutTexts.push({ id: l.id, text: l.text }); }
    const extra = []; for (const l of luts.filter((x) => !x.text)) extra.push([l.id, await lutData(l)]);
    const res = await exportVideo(P, { res: st.res, fps: st.fps, quality: st.quality, signal: ac.signal, luts: lutTexts, lutData: extra, images: [...editorPlayer.images], onProgress: (f, s) => busy('Exporting', f, s, true) });
    const name = `${P.name || getBrand().name || 'Video'} ${res.w}x${res.h}.mp4`;
    busy('Saving', null, name);
    const saved = await saveVideo(res.blob, name); busy(false);
    // a ready-to-post caption from the brand kit when the user has not written one (v9)
    if (!P.caption) { const bk = getBrand(); P.caption = [P.name && !/^(untitled|new project)/i.test(P.name) ? P.name : '', bk.site, (bk.tags || []).join(' ')].filter(Boolean).join('\n\n'); }
    const file = new File([res.blob], name, { type: 'video/mp4' }), webShare = !saved.uri && navigator.canShare?.({ files: [file] });
    const shareBtn = saved.uri ? h('button', { class: 'pill red', onclick: () => shareVideo(saved.uri, P.name) }, 'Share / Post')
      : webShare ? h('button', { class: 'pill red', id: 'webShare', onclick: () => navigator.share({ files: [file], text: P.caption || '' }).catch((e) => e.name !== 'AbortError' && toast(`Share: ${e.message}`)) }, 'Share / Post')
      : h('a', { class: 'pill red', id: 'dlAgain', href: URL.createObjectURL(res.blob), download: name }, '⬇ Download video');
    modal((b, close) => b.append(h('h3', {}, '✓ Exported'), h('p', {}, `${res.w}×${res.h} · ${fmt(res.duration)} · ${(res.blob.size / 1e6).toFixed(1)} MB · ${res.codec.toUpperCase()} · rendered in ${res.seconds.toFixed(0)}s`), h('p', { class: 'hint' }, `Saved to ${saved.where}`),
      qaR ? h('p', { class: 'botsay' }, `🛡 QA score ${qaR.score}/100${qaR.fixed.length ? ` · fixed ${qaR.fixed.length} issue(s)` : ''}${qaR.left.length ? ` · ${qaR.left.length} tip(s) in AI team → QA army` : ''}`) : null,
      h('div', {}, h('label', { class: 'lbl' }, 'Caption (saved as you type)'), liveText(h('textarea', { rows: 4, class: 'capEdit', placeholder: 'Write the post caption, hashtags...' }, P.caption || ''), (v) => { P.caption = v; }, { redraw: false }), h('button', { class: 'pill ghost', onclick: () => navigator.clipboard?.writeText(P.caption || '').then(() => toast('Caption copied')) }, 'Copy caption')),
      h('div', { class: 'row end' }, h('button', { class: 'pill ghost', onclick: close }, 'Close'), shareBtn)));
  } catch (e) { busy(false); toast(e.message, 6000); }
}

// ---------- boot ----------
(async () => {
  go('home');
  await loadPacks().catch((e) => console.warn('packs', e.message));
  pcSync(true);
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden && P) { editorPlayer?.pause(); store.saveProject(P); } });
  history.pushState(null, '', location.href); window.addEventListener('popstate', () => history.pushState(null, '', location.href));
})();
/** Re-edit the open project with a template, awaited (same path as the Director bot's re-edit). */
async function directorRun({ template = 'bd-signature' } = {}) {
  const t = allTemplates().find((x) => x.id === template); if (!t) throw new Error(`no template ${template}`);
  const media = Object.values(P.media), song = media.find((m) => m.kind === 'audio') || null;
  const np = autoEdit({ template: t, media, song, name: P.name, ...(await editOpts(t)) }); np.id = P.id;
  if (localStorage.getItem('autoFix') !== 'off') await preflight(np).catch(() => null);
  before(); P = np; await editorPlayer.prepare(); renderAll(); await store.saveProject(P); commit(`${P.video.length} cuts`); return P;
}
export const __test = { get sel() { return sel; }, audioBuffer, nrMod: () => import('./denoise.js'), removeNoiseFlow, photo3DFlow, directorRun, tplMatchSong, tplLikeVideo, get tplRanked() { return tplRanked; }, aiCommand, cutOutFrame, addImageSticker, speechCaptionsFlow, qaMod: () => import('./qa.js'), brandMod: async () => ({ getBrand, brandText, hasLogo }), setZoom, driveLinkFlow, routeDriveFiles, driveFlow, frameAt, layout, detectLyricsFlow, splitLyric, mergeLyric, editOpts, importPackFlow, sfxBankFor, get packTitles() { return packTitles; }, get pcLuts() { return pcLuts; }, addPro, recipeToTitle, faceMotion: async (id, d) => { const r = await (await import('./ai.js')).faceMotionSeries(await getBlob(id), d, { fps: 5 }); return { n: r.mouth.length, faces: r.faces, moved: Array.from(r.motion).filter((v) => v > 0).length }; }, clipProject, runClipper, autoFootage, tapToTime, stockPanel, get P() { return P; }, get pps() { return pps; }, track: async (blob, kind, d) => (await import('./ai.js')).trackSubjects(blob, kind, d), get player() { return editorPlayer; }, botApi: () => botApi(), templates: () => allTemplates(), openProject, useTemplate, findTemplate, autoEdit, store, doExport, aiCommand, openPanel, select, addOverlay, extractAudio, copyLook, pasteLook, addTextTemplate, autoEnhanceClip, matchAll, clipStats, cycleGuides, splitAudio, exportVideo, mixAudio, exportCover, exportWav, layerToMain, splitSel, delSel, clipToOverlay, zoomFit, loadDvPacks, get dvSfx() { return dvSfx; }, dvSfxMedia, commit, before, renderAll, directorStart };
window.__bd316 = __test;
