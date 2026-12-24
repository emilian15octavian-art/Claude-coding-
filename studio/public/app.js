// BD316 Studio phone UI. Talks to the PC worker (same origin, or the address saved in Settings for the APK).
import { LutPreview } from './lutgl.js';
import { initLayers } from './layers.js';

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v); } for (const k of kids) e.append(k?.nodeType ? k : document.createTextNode(k ?? '')); return e; };

// ---------- connection ----------
const hashTok = new URLSearchParams(location.hash.slice(1)).get('t');
if (hashTok) { localStorage.setItem('tok', hashTok); history.replaceState(null, '', location.pathname); }
const isApp = location.protocol === 'capacitor:' || /^(https?:\/\/)?localhost$/.test(location.host) && !!window.Capacitor;
let BASE = localStorage.getItem('srv') || (isApp ? '' : location.origin);
let TOKEN = localStorage.getItem('tok') || '';
const q = (path) => `${BASE}${path}${path.includes('?') ? '&' : '?'}t=${encodeURIComponent(TOKEN)}`;
const APP_VERSION = '7.0.0'; // kept in step with studio/package.json by scripts/release.mjs
async function api(path, { method = 'GET', body, raw } = {}) {
  if (!BASE && isApp) throw new Error('Set the PC worker address in the PC tab');
  const r = await fetch(`${BASE}${path}`, { method, headers: { authorization: `Bearer ${TOKEN}`, ...(body && !raw ? { 'content-type': 'application/json' } : {}) }, body: raw ? body : body ? JSON.stringify(body) : undefined })
    .catch(() => { throw new Error('Cannot reach the PC worker: is it running, and is the phone on the same Wi-Fi or Tailscale?'); });
  const t = await r.text(); let j;
  if (r.status === 401) toast('The PC refused the token: paste the token the PC prints (PC tab).'); try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
  return j;
}
function upload(file, onProgress) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${BASE}/api/upload?name=${encodeURIComponent(file.name)}`);
    x.setRequestHeader('authorization', `Bearer ${TOKEN}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? res(JSON.parse(x.responseText)) : rej(new Error(x.responseText)));
    x.onerror = () => rej(new Error('upload failed: is the PC worker reachable?'));
    x.send(file);
  });
}

// ---------- views ----------
let current = null; // open project
let layersUI = null; // on-video layer editor (layers.js)
function show(view) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== `view-${view}`;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.view === view || (view === 'editor' && b.dataset.view === 'projects')));
  if (view === 'projects') loadProjects();
  if (view === 'assets') loadAssets();
  if (view === 'templates') loadTemplates();
  if (view === 'settings') loadCaps();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

$('#srv').value = BASE; $('#tok').value = TOKEN;
$('#connect').onclick = async () => { BASE = $('#srv').value.replace(/\/$/, ''); TOKEN = $('#tok').value.trim(); localStorage.setItem('srv', BASE); localStorage.setItem('tok', TOKEN); await loadCaps(); listen(); };
async function loadCaps() {
  const box = $('#caps'); box.textContent = 'Checking…';
  try {
    const c = await api('/api/capabilities');
    box.replaceChildren(...[['FFmpeg', c.ffmpeg], ['Ollama', c.ollama?.length ? c.ollama.join(', ') : false], ['Demucs stems', c.demucs], ['Whisper lyrics', c.whisper], ['OpenCV reframe', c.opencv], ['yt-dlp', c.ytdlp], [`Encoder ${c.venc}`, true]].map(([n, v]) => el('span', { class: v ? 'on' : 'off' }, `${v ? '✓' : '✗'} ${n}${typeof v === 'string' ? `: ${v}` : ''}`)));
    $('#dirs').value = (c.assetDirs || []).join('\n');
    const h = await api('/api/health').catch(() => ({}));
    $('#ver').textContent = `App v${APP_VERSION} · PC worker v${h.version || '?'}${h.version && h.version !== APP_VERSION ? ' (update one side so they match)' : ''}`;
  } catch (e) { box.textContent = `Not connected: ${e.message}`; }
}
$('#sync').onclick = async () => { const dirs = $('#dirs').value.split('\n').map((s) => s.trim()).filter(Boolean); await api('/api/assets/sync', { method: 'POST', body: { dirs } }); $('#caps').append(el('span', { class: 'on' }, 'Sync started')); };

// ---------- live job updates (SSE) ----------
const jobs = new Map(); let es;
function listen() {
  if (!BASE && !location.origin.startsWith('http')) return;
  es?.close(); es = new EventSource(q('/api/events'));
  es.onmessage = (m) => {
    const j = JSON.parse(m.data); jobs.set(j.id, j);
    const active = [...jobs.values()].filter((x) => x.status === 'running' || x.status === 'queued');
    $('#jobs').textContent = active.length ? `${active[0].type} ${Math.round(active[0].progress * 100)}%${active[0].msg ? ` · ${active[0].msg}` : ''}` : '';
    waiters.get(j.id)?.(j);
    if (current && j.project === current.id && j.status === 'done' && j.type !== 'direct') openProject(current.id, true);
  };
}
const waiters = new Map();
const waitJob = (job, onTick) => new Promise((res, rej) => waiters.set(job.id, (j) => { onTick?.(j); if (j.status === 'done') { waiters.delete(job.id); res(j); } if (j.status === 'failed' || j.status === 'cancelled') { waiters.delete(job.id); rej(new Error(j.error || j.status)); } }));

// ---------- new edit ----------
const picked = [];
const kindOf = (f) => (/\.(lrc|srt|json|txt)$/i.test(f.name) ? 'lyrics' : f.type.startsWith('audio') ? 'music' : f.type.startsWith('image') ? 'photo' : 'clip');
$('#files').onchange = (e) => { for (const f of e.target.files) picked.push({ file: f, role: kindOf(f), progress: 0 }); e.target.value = ''; drawFiles(); };
function drawFiles() {
  $('#filelist').replaceChildren(...picked.map((p, i) => el('li', {},
    el('span', { class: 'name' }, p.file.name),
    p.role === 'clip' || p.role === 'performance' ? el('select', { 'aria-label': 'Clip role', onchange: (e) => (p.role = e.target.value) }, ...['clip', 'performance'].map((r) => el('option', { value: r, selected: p.role === r }, r === 'performance' ? 'lip-sync take' : 'B-roll'))) : el('b', {}, p.role),
    el('span', { class: 'bar', style: `width:${Math.round(p.progress * 60)}px` }),
    el('button', { 'aria-label': `Remove ${p.file.name}`, onclick: () => { picked.splice(i, 1); drawFiles(); } }, '✕'))));
}
$('#go').onclick = async () => {
  const st = $('#newstatus');
  if (!picked.length) { st.textContent = 'Add at least one clip, photo or song.'; return; }
  try {
    $('#go').disabled = true;
    for (const p of picked) if (!p.id) { st.textContent = `Uploading ${p.file.name}…`; p.id = (await upload(p.file, (x) => { p.progress = x; drawFiles(); })).id; }
    const outs = [...document.querySelectorAll('#outputs input[type=checkbox]:checked')].map((c) => c.value);
    const custom = $('#custom').value.trim(); if (/^\d{2,4}x\d{2,4}$/.test(custom)) outs.push(custom);
    const body = {
      uploads: picked.filter((p) => p.role !== 'lyrics').map((p) => p.id),
      musicId: picked.find((p) => p.role === 'music')?.id, lyrics: picked.find((p) => p.role === 'lyrics')?.id,
      sync: picked.filter((p) => p.role === 'performance').map((p) => p.id),
      mode: $('#mode').value || undefined, outputs: outs, title: $('#title').value, targetLen: +$('#len').value,
      stems: $('#stems').checked, transcribe: $('#transcribe').checked, templateId: $('#tplsel').value || undefined,
      ...($('#hook').value.trim() ? { hook: $('#hook').value.trim() } : {}),
    };
    const { project, job } = await api('/api/projects', { method: 'POST', body });
    st.textContent = 'Analysing beats, cuts, colour…';
    const done = await waitJob(job, (j) => (st.textContent = `${j.msg || 'Working'} · ${Math.round(j.progress * 100)}%`));
    st.textContent = `${done.result.reason}. ${done.result.clips} shots${done.result.bpm ? `, ${done.result.bpm} BPM` : ''}. Look: ${done.result.lut || 'none'}`;
    picked.length = 0; drawFiles();
    openProject(project);
  } catch (e) { st.textContent = `Problem: ${e.message}`; } finally { $('#go').disabled = false; }
};

// ---------- projects ----------
async function loadProjects() {
  const list = await api('/api/projects').catch(() => []);
  $('#plist').replaceChildren(...list.map((p) => {
    const r = (p.renders?.final || p.renders?.preview || [])[0];
    return el('li', {}, r ? el('img', { src: q(`/api/projects/${p.id}/out/${r.thumb}`), alt: '', loading: 'lazy' }) : '', el('h3', {}, p.title || p.id), el('p', { class: 'hint' }, `${p.mode || ''} · ${p.status} · ${new Date(p.updated).toLocaleString()}`), el('button', { class: 'primary', onclick: () => openProject(p.id) }, 'Open'));
  }));
}

// ---------- editor ----------
let lutPrev = null, registry = null, selected = null, pin = null;
async function openProject(pid, keepView) {
  if (current && current.id !== pid) await flushSave();
  current = await api(`/api/projects/${pid}`);
  if (!keepView) show('editor');
  if (!registry) registry = await api('/api/assets').catch(() => ({ luts: [], sfx: [] }));
  const g = current.graph;
  $('#outsel').replaceChildren(...g.outputs.map((o) => el('option', { value: o }, o)));
  $('#summary').textContent = `${g.mode.toUpperCase()} · ${dur(g).toFixed(1)} s · ${g.clips.length} shots${g.music ? ` · ${g.music.bpm} BPM` : ''}`;
  $('#lutsel').replaceChildren(el('option', { value: '' }, 'No LUT'), ...registry.luts.map((l) => el('option', { value: l.id, selected: l.id === g.grade.lut }, `${l.pack} · ${l.name}`)));
  $('#lutint').value = g.grade.intensity; $('#grain').value = g.grade.grain; $('#glow').value = g.grade.glow; $('#vig').value = g.grade.vignette;
  drawTexts(); drawExports(); setPlayer(); drawTimeline();
}
const dur = (g) => g.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / c.speed), 0);
function setPlayer() {
  const v = $('#player'), aspect = $('#outsel').value;
  const r = [...(current.renders?.final || []), ...(current.renders?.preview || [])].find((x) => x.aspect === aspect);
  v.crossOrigin = 'anonymous';
  const clean = layersUI?.on && [...(current.renders?.preview || [])].find((x) => x.aspect === aspect && x.clean);
  if (r) { const t = v.currentTime; v.src = q(`/api/projects/${current.id}/out/${clean ? clean.clean : r.file}`); if (t) v.addEventListener('loadedmetadata', () => (v.currentTime = t), { once: true }); $('#renderinfo').textContent = `${r.file} · ${r.duration}s · ${r.lufs} LUFS · peak ${r.truePeak} dBTP`; }
  else { const first = current.inputs.uploads.find((u) => current.graph.sources[u]?.kind === 'video'); if (first) v.src = q(`/api/uploads/${first}`); $('#renderinfo').textContent = 'No render yet: tap Preview render (fast, half size).'; }
}
$('#outsel').onchange = setPlayer;
layersUI = initLayers({ $, el, api, q, saveSoon: () => saveSoon(), player: $('#player'), current: () => current, onSelect: (l) => lpanel(l), onChange: () => { drawTexts(); const l = layersUI.selected(); if (l) syncPanel(l); } });
// keep panel sliders in step while dragging on the video
function syncPanel(l) { for (const inp of $('#layerpanel').querySelectorAll('input[type=range]')) { const k = inp.closest('label')?.textContent.trim().split(' ')[0]; const map = { Size: l.kind === 'text' || l.kind === 'lyrics' ? 'size' : 'width', Rotate: 'rotate', Opacity: 'opacity' }; if (map[k] && l.o[map[k]] !== undefined) inp.value = l.o[map[k]]; } }
async function render(quality) {
  await flushSave();
  const job = await api(`/api/projects/${current.id}/render`, { method: 'POST', body: { quality } });
  $('#renderinfo').textContent = `${quality} render queued…`;
  await waitJob(job, (j) => ($('#renderinfo').textContent = `Rendering ${quality}: ${Math.round(j.progress * 100)}%`)).catch((e) => ($('#renderinfo').textContent = `Render failed: ${e.message}`));
  await openProject(current.id, true);
}
$('#btnPreview').onclick = () => render('preview');
$('#btnFinal').onclick = () => render('final');

// prompt bar (Ollama on the PC, rule engine fallback)
$('#promptform').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('#prompt').value.trim(); if (!text) return;
  const log = $('#promptlog'); log.textContent = 'Thinking…';
  await flushSave();
  try {
    const r = await api(`/api/projects/${current.id}/prompt`, { method: 'POST', body: { text } });
    log.textContent = `${r.engine}: ${r.log.join(' · ')}`;
    $('#prompt').value = ''; current.graph = r.graph; await openProject(current.id, true);
  } catch (err) { log.textContent = `Could not apply: ${err.message}`; }
};
$('#undo').onclick = async () => { try { await flushSave(); await api(`/api/projects/${current.id}/undo`, { method: 'POST' }); await openProject(current.id, true); } catch (e) { $('#promptlog').textContent = e.message; } };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('#mic').hidden = !SR;
$('#mic').onclick = () => { const r = new SR(); r.lang = navigator.language || 'en-US'; r.onresult = (e) => { $('#prompt').value = e.results[0][0].transcript; }; r.start(); };

let edits = 0;
async function saveGraph() {
  const n = edits;
  try {
    const r = await api(`/api/projects/${current.id}/graph`, { method: 'PUT', body: { graph: current.graph } });
    if (n === edits && !document.querySelector('.lframe.dragging')) current.graph = r.graph; // keep local edits made while this save was in flight
    $('#renderinfo').dataset.dirty = '1';
  } catch (e) { $('#promptlog').textContent = `Not saved: ${e.message}`; }
  drawTimeline(); drawTexts(); layersUI?.draw();
}
let saveT = null, saving = null;
const saveSoon = () => { edits++; clearTimeout(saveT); saveT = setTimeout(() => { saveT = null; saving = saveGraph().finally(() => (saving = null)); }, 400); };
/** Push pending edits before any server-side action (render, prompt, undo, new layer), so nothing is lost. */
async function flushSave() { if (saveT) { clearTimeout(saveT); saveT = null; saving = saveGraph().finally(() => (saving = null)); } if (saving) await saving; }
for (const [id, key] of [['#lutint', 'intensity'], ['#grain', 'grain'], ['#glow', 'glow'], ['#vig', 'vignette']]) $(id).oninput = (e) => { current.graph.grade[key] = +e.target.value; if (lutPrev && key === 'intensity') lutPrev.amount = +e.target.value; saveSoon(); };
$('#lutsel').onchange = async (e) => { current.graph.grade.lut = e.target.value || null; saveSoon(); if ($('#livelut').checked) loadLivelut(); };
$('#livelut').onchange = (e) => (e.target.checked ? loadLivelut() : lutPrev?.stop());
async function loadLivelut() {
  const id = current.graph.grade.lut; if (!id) return;
  try {
    lutPrev ||= new LutPreview($('#player'), $('#lutcanvas'));
    const r = await fetch(q(`/api/luts/${id}/data`)); const size = +r.headers.get('x-lut-size');
    lutPrev.setLut(new Uint8Array(await r.arrayBuffer()), size); lutPrev.amount = +current.graph.grade.intensity; lutPrev.start();
  } catch (e) { $('#renderinfo').textContent = `Live preview unavailable: ${e.message}`; $('#livelut').checked = false; }
}

// tap the preview to place text exactly there (fractions of the frame)
$('#stage').addEventListener('click', (e) => {
  const v = $('#player'); if (layersUI?.on || !v.videoWidth || e.target.closest('button')) return;
  const r = v.getBoundingClientRect(), ar = v.videoWidth / v.videoHeight;
  let w = r.width, h = r.width / ar; if (h > r.height) { h = r.height; w = h * ar; }
  const x = (e.clientX - (r.left + (r.width - w) / 2)) / w, y = (e.clientY - (r.top + (r.height - h) / 2)) / h;
  if (x < 0 || x > 1 || y < 0 || y > 1 || e.clientY > r.bottom - 48) return; // leave the native controls alone
  pin = { x: +x.toFixed(3), y: +y.toFixed(3) };
  $('#stage .pin')?.remove(); $('#stage').append(el('span', { class: 'pin', style: `left:${e.clientX - $('#stage').getBoundingClientRect().left}px;top:${e.clientY - $('#stage').getBoundingClientRect().top}px` }));
  $('#tanchor').value = ''; $('#tstart').value = v.currentTime.toFixed(1);
});
$('#tadd').onclick = async () => {
  await flushSave();
  const text = $('#ttext').value.trim(); if (!text) return;
  const op = { op: 'text', kind: $('#tkind').value, text, start: +$('#tstart').value, duration: +$('#tdur').value, ...(pin ? { pos: pin } : { anchor: $('#tanchor').value || 'center' }) };
  const r = await api(`/api/projects/${current.id}/prompt`, { method: 'POST', body: { ops: [op] } });
  $('#promptlog').textContent = r.log.join(' · '); $('#ttext').value = ''; pin = null; $('#stage .pin')?.remove();
  await openProject(current.id, true);
};
function drawTexts() {
  if (!layersUI) return;
  const sel = layersUI.selected()?.key;
  const items = [];
  const G = current.graph, B = layersUI;
  for (const o of G.overlays || []) items.push({ key: o.id, label: o.type === 'image' ? 'picture' : B.kindOf(o), text: o.type === 'image' ? G.sources[o.source]?.name || 'picture' : o.text, sub: `${o.start.toFixed(1)}–${o.end.toFixed(1)} s` });
  if ((G.words || []).length) items.push({ key: 'lyrics', label: 'lyrics', text: `${G.captions.style} · ${G.captions.enabled === false ? 'off' : 'on'}`, sub: 'whole song' });
  items.push({ key: 'logo', label: 'logo', text: G.brand?.logo?.enabled === false ? 'hidden' : 'Bleeding Debts 316', sub: G.brand?.logo?.start != null ? `${G.brand.logo.start}–${G.brand.logo.end ?? 'end'} s` : 'whole video' });
  $('#texts').replaceChildren(...items.map((it) => el('li', { class: it.key === sel ? 'sel' : '' },
    el('button', { class: 'lpick', onclick: () => { if (it.key === 'logo' && G.brand?.logo?.enabled === false) { B.logoSet({ enabled: true }); saveSoon(); } layersUI.select(it.key); } }, el('b', {}, it.label), el('span', {}, it.text), el('small', {}, it.sub)))));
}

// ---------- layer editor (drag / resize / rotate / restyle any layer at any time) ----------
const touch = () => { layersUI.draw(); saveSoon(); drawTexts(); };
function lpanel(l) {
  const box = $('#layerpanel');
  if (!l) { box.hidden = true; drawTexts(); return; }
  box.hidden = false;
  const key = l.key, L = () => layersUI.find(key), O = () => L()?.o;
  const set = (patch) => { const x = L(); if (!x) return; if (x.kind === 'logo') layersUI.logoSet(patch); else Object.assign(x.o, patch); touch(); };
  const num = (label, k, min, max, step, def) => el('label', {}, `${label} `, el('input', { type: 'range', min, max, step, value: O()?.[k] ?? def, oninput: (e) => set({ [k]: +e.target.value }) }));
  const swatches = (k, extra = []) => el('div', { class: 'swatches' }, ...['white', 'black', 'red', 'gold', ...extra].map((c) => el('button', { type: 'button', class: `sw sw-${c}`, 'aria-label': c, onclick: () => set({ [k]: c }) })),
    el('input', { type: 'color', 'aria-label': 'Any colour', value: /^#/.test(O()?.[k] || '') ? O()[k] : '#ffffff', oninput: (e) => set({ [k]: e.target.value }) }));
  const t = () => +$('#player').currentTime.toFixed(2);
  const timing = () => el('div', { class: 'grid2' },
    el('label', {}, 'From (s)', el('input', { type: 'number', step: 0.1, min: 0, value: O()?.start ?? '', placeholder: 'start', onchange: (e) => (e.target.value !== '' || L().kind === 'logo') && set({ start: e.target.value === '' ? undefined : +e.target.value }) })),
    el('label', {}, 'To (s)', el('input', { type: 'number', step: 0.1, min: 0, value: O()?.end ?? '', placeholder: 'end', onchange: (e) => (e.target.value !== '' || L().kind === 'logo') && set({ end: e.target.value === '' ? undefined : +e.target.value }) })),
    el('button', { type: 'button', onclick: () => { set({ start: t() }); lpanel(L()); } }, '⇤ Start here'), el('button', { type: 'button', onclick: () => { set({ end: t() }); lpanel(L()); } }, 'End here ⇥'));
  const snap = () => el('div', { class: 'snap', role: 'group', 'aria-label': 'Snap to' }, ...['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'].map((a) => el('button', { type: 'button', 'aria-label': a, onclick: () => {
    const x = L(); if (x.kind === 'logo') layersUI.logoSet({ pos: undefined, position: a }); else if (x.kind === 'lyrics') { delete x.o.pos; x.o.position = a; } else { delete x.o.pos; x.o.anchor = a; } touch();
  } }, '•')));
  const kids = [];
  if (l.kind === 'text') {
    const o = l.o, kind = layersUI.kindOf(o);
    kids.push(el('b', {}, 'Text layer'),
      el('label', {}, 'Text', el('textarea', { rows: 2, maxlength: 300, oninput: (e) => set({ text: e.target.value }) }, o.text)),
      el('div', { class: 'grid2' },
        el('label', {}, 'Kind', el('select', { onchange: (e) => { const v = e.target.value; const x = O(); if (['hook', 'caption', 'text', 'description', 'cta'].includes(v)) { x.type = v; delete x.preset; } else { x.type = 'title'; x.preset = v; } touch(); } }, ...layersUI.KINDS.map(([v, n]) => el('option', { value: v, selected: v === kind }, n)))),
        el('label', {}, 'Font', el('select', { onchange: (e) => set({ font: e.target.value }) }, el('option', { value: '' }, 'Brand default'), ...layersUI.FONTS.map(([v, n]) => el('option', { value: v, selected: v === o.font }, n))))),
      num('Size', 'size', 0.015, 0.25, 0.005, 0.06), el('span', { class: 'hint' }, 'Text colour'), swatches('color'),
      el('span', { class: 'hint' }, 'Box behind the text'), el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => set({ box: undefined }) }, 'Brand'), el('button', { type: 'button', onclick: () => set({ box: 'none' }) }, 'No box')), swatches('box'),
      el('span', { class: 'hint' }, 'Outline (when there is no box)'), swatches('outline'),
      num('Opacity', 'opacity', 0.1, 1, 0.05, 1), num('Rotate (°)', 'rotate', -180, 180, 1, 0),
      el('label', {}, 'Animation', el('select', { onchange: (e) => set({ anim: e.target.value }) }, ...layersUI.ANIMS.map(([v, n]) => el('option', { value: v, selected: v === (o.anim || 'auto') }, n)))),
      timing(), el('span', { class: 'hint' }, 'Snap to'), snap(),
      el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => { const x = structuredClone(O()); x.id = `L${Date.now().toString(36)}`; x.pos = { x: Math.min(0.95, (x.pos?.x ?? 0.5) + 0.05), y: Math.min(0.95, (x.pos?.y ?? 0.5) + 0.05) }; delete x.anchor; current.graph.overlays.push(x); touch(); layersUI.select(x.id); } }, 'Duplicate'),
        el('button', { type: 'button', class: 'danger', onclick: () => layersUI.remove(L()) }, 'Delete')));
  } else if (l.kind === 'image') {
    kids.push(el('b', {}, 'Picture layer'), num('Size', 'width', 0.03, 1, 0.01, 0.3), num('Opacity', 'opacity', 0.1, 1, 0.05, 1), num('Rotate (°)', 'rotate', -180, 180, 1, 0), timing(), el('span', { class: 'hint' }, 'Snap to'), snap(),
      el('div', { class: 'row' }, el('button', { type: 'button', onclick: async (e) => {
        e.target.disabled = true; e.target.textContent = 'Cutting out…';
        try {
          await flushSave();
          const o = O(), r = await api(`/api/uploads/${o.source.replace(/^img/, '')}/cutout`, { method: 'POST' });
          const res = await api(`/api/projects/${current.id}/layers`, { method: 'POST', body: { upload: r.id, pos: o.pos, width: o.width, start: o.start, duration: o.end - o.start } });
          res.graph.overlays = res.graph.overlays.filter((x) => x.id !== key); current.graph = res.graph; await saveGraph(); layersUI.select(current.graph.overlays.at(-1).id);
        } catch (err) { e.target.textContent = err.message; }
      } }, 'Remove background (AI)'), el('button', { type: 'button', class: 'danger', onclick: () => layersUI.remove(L()) }, 'Delete')));
  } else if (l.kind === 'logo') {
    kids.push(el('b', {}, 'Logo (the site logo, never recoloured)'), num('Size', 'width', 0.04, 0.6, 0.01, 0.16), num('Opacity', 'opacity', 0.1, 1, 0.05, 0.92), num('Rotate (°)', 'rotate', -180, 180, 1, 0),
      el('p', { class: 'hint' }, 'Leave From/To empty to show it on the whole video.'), timing(), el('span', { class: 'hint' }, 'Snap to a corner'), snap(),
      el('button', { type: 'button', class: 'danger', onclick: () => layersUI.remove(L()) }, 'Hide logo'));
  } else if (l.kind === 'lyrics') {
    const o = l.o;
    kids.push(el('b', {}, 'Lyrics / captions block'),
      el('label', {}, el('input', { type: 'checkbox', checked: o.enabled !== false, onchange: (e) => set({ enabled: e.target.checked }) }), ' Show lyrics'),
      el('label', {}, 'Style', el('select', { onchange: (e) => set({ style: e.target.value }) }, ...[['karaoke', 'Karaoke sweep'], ['pop', 'Word pop'], ['heavy', 'Heavy kinetic'], ['clean', 'Clean subtitles']].map(([v, n]) => el('option', { value: v, selected: v === o.style }, n)))),
      el('label', {}, 'Font', el('select', { onchange: (e) => set({ font: e.target.value }) }, el('option', { value: '' }, 'Brand default'), ...layersUI.FONTS.map(([v, n]) => el('option', { value: v, selected: v === o.font }, n)))),
      num('Size', 'size', 0.015, 0.2, 0.005, 0.06), el('span', { class: 'hint' }, 'Words'), swatches('fill'), el('span', { class: 'hint' }, 'Word being sung'), swatches('active'),
      num('Opacity', 'opacity', 0.1, 1, 0.05, 1), num('Rotate (°)', 'rotate', -45, 45, 1, 0), el('span', { class: 'hint' }, 'Snap to'), snap());
  }
  box.replaceChildren(...kids);
  drawTexts();
}
$('#btnLayers').onclick = (e) => { const v = layersUI.toggle(); e.currentTarget.setAttribute('aria-pressed', v); $('#lplay').hidden = $('#lscrub').hidden = !v; setPlayer(); }; // edit mode plays the text-free preview
$('#lall').onchange = (e) => layersUI.showAll(e.target.checked);
$('#lplay').onclick = () => { const v = $('#player'); v.paused ? v.play() : v.pause(); };
$('#player').addEventListener('play', () => ($('#lplay').textContent = '⏸')); $('#player').addEventListener('pause', () => ($('#lplay').textContent = '▶'));
$('#player').addEventListener('timeupdate', () => { const v = $('#player'); if (v.duration) $('#lscrub').value = v.currentTime / v.duration; });
$('#lscrub').oninput = (e) => { const v = $('#player'); if (v.duration) v.currentTime = +e.target.value * v.duration; };
$('#addText').onclick = () => {
  const t = +$('#player').currentTime.toFixed(2), D = dur(current.graph);
  const o = { id: `L${Date.now().toString(36)}`, type: 'caption', text: 'Your text', start: Math.min(t, Math.max(0, D - 1)), end: Math.min(D || t + 3, t + 3), pos: { x: 0.5, y: 0.5 } };
  if (!(o.end > o.start)) o.end = o.start + 1;
  current.graph.overlays.push(o);
  if (!layersUI.on) $('#btnLayers').click();
  touch(); layersUI.select(o.id); $('#layerpanel textarea')?.select();
};
$('#addPic').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  $('#promptlog').textContent = `Uploading ${f.name}…`;
  try {
    const up = await upload(f, () => {});
    await flushSave();
    const t = +$('#player').currentTime.toFixed(2);
    const r = await api(`/api/projects/${current.id}/layers`, { method: 'POST', body: { upload: up.id, start: t, pos: { x: 0.5, y: 0.5 }, width: 0.3 } });
    current.graph = r.graph; $('#promptlog').textContent = r.log.join(' · ');
    if (!layersUI.on) $('#btnLayers').click();
    layersUI.select(current.graph.overlays.at(-1).id); drawTexts();
  } catch (err) { $('#promptlog').textContent = `Picture failed: ${err.message}`; }
};
function drawExports() {
  const box = $('#exports'); const name = encodeURIComponent((current.inputs.title || 'edit'));
  box.replaceChildren(
    ...['fcpxml', 'edl', 'otio', 'srt', 'graph'].map((f) => el('a', { href: q(`/api/projects/${current.id}/export/${f}`), download: `${name}.${f}` }, { fcpxml: 'DaVinci (FCPXML)', edl: 'EDL', otio: 'OpenTimelineIO', srt: 'Subtitles .srt', graph: 'Edit JSON' }[f])),
    ...(current.renders?.final || []).flatMap((r) => [el('a', { href: q(`/api/projects/${current.id}/out/${r.file}?dl=1`) }, `MP4 ${r.aspect}`), el('a', { href: q(`/api/projects/${current.id}/out/${r.thumb}?dl=1`) }, `Thumbnail ${r.aspect}`),
      el('button', { onclick: () => hive(r.aspect) }, `Hive draft ${r.aspect}`)]));
}
$('#social').onclick = async () => {
  const out = $('#socialout'); out.textContent = 'Writing…';
  const s = await api(`/api/projects/${current.id}/social`, { method: 'POST', body: {} });
  out.textContent = `Hooks (${s.engine}):\n• ${s.hooks.join('\n• ')}\n\nCaption:\n${s.caption}\n\n${s.hashtags.join(' ')}`;
};
async function hive(aspect) {
  const mediaUrl = prompt('Public link of the MP4 (e.g. your Drive share link). Posting goes only through the site hive.');
  if (mediaUrl === null) return;
  const r = await api(`/api/projects/${current.id}/hive`, { method: 'POST', body: { aspect, mediaUrl, send: !!mediaUrl } });
  $('#socialout').textContent = r.sent ? `Sent to hive (HTTP ${r.status}).` : `Not sent: ${r.why}\n\n${JSON.stringify(r.payload, null, 2)}`;
}

// timeline: sections, shots, beats, text and SFX lanes; tap a shot to inspect it
const COLORS = { intro: '#444', verse: '#5a5a5a', chorus: '#e5383b', drop: '#ff5a1f', solo: '#ffd166', break: '#333', outro: '#444' };
function drawTimeline() {
  const cv = $('#timeline'), g = current.graph, dpr = devicePixelRatio || 1;
  const W = (cv.width = cv.clientWidth * dpr), H = (cv.height = 170 * dpr), D = dur(g) || 1, X = (t) => (t / D) * W;
  const c = cv.getContext('2d'); c.clearRect(0, 0, W, H); c.font = `${11 * dpr}px Nunito, sans-serif`;
  const off = g.music?.offset || 0;
  for (const s of g.music?.sections || []) { c.fillStyle = COLORS[s.label] || '#444'; c.globalAlpha = 0.5; c.fillRect(X(s.start - off), 0, X(s.end - s.start), 14 * dpr); c.globalAlpha = 1; c.fillStyle = '#fff'; if (s.start - off >= 0) c.fillText(s.label, X(s.start - off) + 3, 11 * dpr); }
  c.fillStyle = '#ffffff22'; for (const b of g.music?.beats || []) { const x = X(b - off); if (x >= 0 && x <= W) c.fillRect(x, 16 * dpr, 1, 70 * dpr); }
  g.clips.forEach((cl, i) => {
    const x = X(cl.start), w = Math.max(2, X((cl.out - cl.in) / cl.speed));
    c.fillStyle = cl.fx?.flash ? '#e5383b' : i % 2 ? '#2a2a2a' : '#3a3a3a'; c.fillRect(x, 20 * dpr, w - 1, 60 * dpr);
    if (cl.lut) { c.fillStyle = '#ffd166'; c.fillRect(x, 74 * dpr, w - 1, 6 * dpr); }
    if (cl.ramp || cl.speed !== 1) { c.fillStyle = '#fff'; c.fillText(`${cl.speed}x`, x + 2, 34 * dpr); }
    if (selected === i) { c.strokeStyle = '#ffd166'; c.lineWidth = 3 * dpr; c.strokeRect(x + 1, 21 * dpr, w - 3, 58 * dpr); }
  });
  c.fillStyle = '#ffd166'; for (const o of g.overlays || []) c.fillRect(X(o.start), 96 * dpr, Math.max(3, X(o.end - o.start)), 14 * dpr);
  c.fillStyle = '#7ee2a0'; for (const s of g.sfx || []) c.fillRect(X(s.start), 120 * dpr, 4 * dpr, 14 * dpr);
  c.fillStyle = '#888'; c.fillText('text', 2, 108 * dpr); c.fillText('sfx', 2, 132 * dpr);
  const t = $('#player').currentTime; c.fillStyle = '#fff'; c.fillRect(X(t), 0, 2 * dpr, H);
}
$('#player').addEventListener('timeupdate', () => current && drawTimeline());
addEventListener('resize', () => current && drawTimeline());
$('#timeline').addEventListener('click', (e) => {
  const g = current.graph, r = e.target.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width) * dur(g);
  selected = g.clips.findIndex((c) => t >= c.start && t < c.start + (c.out - c.in) / c.speed);
  const v = $('#player'); if (v.duration) v.currentTime = Math.min(v.duration - 0.05, t);
  drawTimeline(); inspect();
});
function inspect() {
  const box = $('#inspector'), c = current.graph.clips[selected];
  if (!c) { box.hidden = true; return; }
  box.hidden = false;
  const fx = (k, label, val) => el('label', {}, el('input', { type: 'checkbox', checked: !!c.fx?.[k], onchange: (e) => { c.fx[k] = e.target.checked ? val : 0; saveSoon(); } }), ` ${label}`);
  box.replaceChildren(
    el('b', {}, `${current.graph.sources[c.source].name} · ${c.section || ''}`), el('p', { class: 'hint' }, `source ${c.in.toFixed(2)}–${c.out.toFixed(2)} s → timeline ${c.start.toFixed(2)} s`),
    el('label', {}, 'Speed', el('input', { type: 'range', min: 0.25, max: 3, step: 0.05, value: c.speed, oninput: (e) => { c.speed = +e.target.value; saveSoon(); } })),
    el('div', { class: 'grid2' }, fx('flash', 'Flash', true), fx('zoomPunch', 'Zoom punch', 0.12), fx('shake', 'Shake', 0.5), fx('pushIn', 'Push-in', 0.05)),
    el('label', {}, 'Shot LUT', el('select', { onchange: (e) => { c.lut = e.target.value || undefined; saveSoon(); } }, el('option', { value: '' }, 'Same as edit'), ...registry.luts.map((l) => el('option', { value: l.id, selected: l.id === c.lut }, `${l.pack} · ${l.name}`)))),
    el('label', {}, el('input', { type: 'checkbox', checked: !!c.ramp, onchange: (e) => { c.ramp = e.target.checked ? { from: 1, to: 0.5, curve: 'ease' } : undefined; saveSoon(); } }), ' Speed ramp (1x → 0.5x)'));
}

// ---------- assets ----------
async function loadAssets() {
  registry = await api('/api/assets').catch(() => ({ luts: [], sfx: [] }));
  const draw = () => {
    const f = $('#lutfilter').value.toLowerCase();
    $('#lutgrid').replaceChildren(...registry.luts.filter((l) => !f || `${l.pack} ${l.name} ${l.fp.tags.join(' ')}`.toLowerCase().includes(f)).slice(0, 300).map((l) => el('li', {},
      el('img', { src: q(`/api/luts/${l.id}/thumb`), alt: '', loading: 'lazy' }),
      el('div', {}, l.name, el('small', {}, `${l.pack} · ${l.fp.tags.join(', ') || 'neutral'}`)),
      current ? el('button', { onclick: async () => { await api(`/api/projects/${current.id}/prompt`, { method: 'POST', body: { ops: [{ op: 'setLut', lut: l.id }] } }); openProject(current.id); } }, 'Use on current edit') : '')));
  };
  $('#lutfilter').oninput = draw; draw();
  $('#sfxlist').replaceChildren(...registry.sfx.slice(0, 400).map((s) => el('li', {}, el('b', {}, s.category), `${s.name} · ${s.duration}s · peak ${s.peakAt}s`)));
}

// ---------- templates ----------
async function loadTemplates() {
  const list = await api('/api/templates').catch(() => []);
  $('#tpllist').replaceChildren(...list.map((t) => el('li', {}, el('h3', {}, t.name), el('p', { class: 'hint' }, `${t.bpm || '?'} BPM · shot ${t.avgShot}s · ${Math.round((t.cutsOnBeat || 0) * 100)}% cuts on beat`), el('div', { class: 'row' }, ...(t.palette?.colors || []).map((c) => el('span', { style: `width:22px;height:22px;border-radius:4px;background:${c}` }))))));
  $('#tplsel').replaceChildren(el('option', { value: '' }, 'None'), ...list.map((t) => el('option', { value: t.id }, t.name)));
}
$('#tplgo').onclick = async () => {
  const f = $('#tplfile').files[0], url = $('#tplurl').value.trim();
  const body = f ? { upload: (await upload(f, () => {})).id, name: f.name } : url ? { url } : null;
  if (!body) return;
  const job = await api('/api/templates', { method: 'POST', body });
  await waitJob(job).catch((e) => toast(`Template failed: ${e.message}`));
  loadTemplates();
};

// ---------- toasts: every unexpected error is shown, never silent ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 6000); }
addEventListener('unhandledrejection', (e) => toast(e.reason?.message || String(e.reason)));
addEventListener('error', (e) => e.message && toast(e.message));

// phones freeze background apps: save pending edits the moment the app is hidden
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && current && flushSave());

// ---------- boot ----------
// PWA only: inside the Android app the files ship in the APK, so no service worker (it could serve stale code after an update)
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.Capacitor && typeof __APP_BUILD__ === 'undefined') navigator.serviceWorker.register('sw.js').catch(() => {});
const params = new URLSearchParams(location.hash.slice(1));
if (location.hash.startsWith('#share') && params.get('url')) { show('templates'); $('#tplurl').value = params.get('url'); }
if (!TOKEN || (!BASE && isApp)) show('settings'); else { listen(); loadTemplates(); }
