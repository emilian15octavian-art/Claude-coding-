// 🖼 Hive gallery tray: an Instagram-style bottom sheet that feeds every editor on /admin/.
// - "＋ Phone gallery" uses accept="image/*,video/*" (audio: "audio/*") only, so Android opens its photo picker,
//   never the raw file explorer that extension lists like ".mov" trigger.
// - Everything picked (or shared in from the phone's Gallery app via the AI-Hive share target) is cached in
//   IndexedDB with a thumbnail (media-store.mjs), so swapping a slot never reopens the phone picker.
// - "Use" hands the picks, in tap order, to the editor's own file input (DataTransfer + change event), so the
//   Templates, Reel, Lab, Studio and fan-wall editors work unchanged.
import * as M from './media-store.mjs';

const TARGETS = [
  { input: 'tp-files', label: 'Templates', accept: 'media', max: Infinity, anchor: 'tp-drop' },
  { input: 'rl-files', label: 'Hook Reel', accept: 'media', max: Infinity, anchor: 'rl-drop' },
  { input: 'rl-audio', label: 'Reel sound', accept: 'audio', max: 1 },
  { input: 'lab-file', label: 'Photo & Video Lab', accept: 'media', max: 1, anchor: 'lab-drop' },
  { input: 'st-file', label: 'Post to socials', accept: 'media', max: 1 },
  { input: 'photo', label: 'Fan wall photo', accept: 'image', max: 1 },
  { input: 'vfile', label: 'Fan wall video', accept: 'video', max: 1 },
].filter((t) => document.getElementById(t.input));
const PICKER_ACCEPT = { media: 'image/*,video/*', audio: 'audio/*', image: 'image/*', video: 'video/*' };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ---------- sheet ----------
const backdrop = el('div', 'tray-back'); backdrop.hidden = true;
const sheet = el('div', 'tray half'); sheet.hidden = true;
sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'tray-title');
const grab = el('button', 'tray-grab'); grab.type = 'button'; grab.setAttribute('aria-label', 'Make the gallery taller or shorter');
const head = el('div', 'tray-head');
const title = el('h3', null, '🖼 Hive gallery'); title.id = 'tray-title';
const addBtn = el('button', 'tray-add ghost', '＋ Phone gallery'); addBtn.type = 'button'; addBtn.id = 'tray-add';
const closeBtn = el('button', 'tray-x ghost', '✕'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close the gallery');
head.append(title, addBtn, closeBtn);
const pills = el('div', 'tray-pills'); pills.setAttribute('role', 'tablist'); pills.setAttribute('aria-label', 'Show');
const grid = el('div', 'tray-grid'); grid.id = 'tray-grid';
const empty = el('p', 'tray-empty muted', '');
const foot = el('div', 'tray-foot');
const targetSel = el('select', 'tray-target'); targetSel.id = 'tray-target'; targetSel.setAttribute('aria-label', 'Send to');
for (const t of TARGETS) { const o = el('option', null, t.label); o.value = t.input; targetSel.append(o); }
const saveBtn = el('button', 'tray-save ghost', '☆ Save'); saveBtn.type = 'button'; saveBtn.id = 'tray-save';
const delBtn = el('button', 'tray-del ghost', '🗑'); delBtn.type = 'button'; delBtn.id = 'tray-del'; delBtn.setAttribute('aria-label', 'Remove the picked items from the gallery');
const useBtn = el('button', 'tray-use', 'Use'); useBtn.type = 'button'; useBtn.id = 'tray-use';
const status = el('p', 'tray-msg small'); status.setAttribute('role', 'status'); status.id = 'tray-msg';
foot.append(targetSel, saveBtn, delBtn, useBtn);
const picker = el('input'); picker.type = 'file'; picker.multiple = true; picker.className = 'sr-file'; picker.id = 'tray-picker'; picker.tabIndex = -1; picker.accept = PICKER_ACCEPT.media; picker.setAttribute('aria-hidden', 'true');
sheet.append(grab, head, pills, grid, empty, status, foot, picker);
document.body.append(backdrop, sheet);

let state = { target: TARGETS[0], pill: 'recent', order: [], items: [], urls: [], lastFocus: null };
const target = () => TARGETS.find((t) => t.input === targetSel.value) || TARGETS[0];

for (const p of [{ id: 'bank', label: '🏦 Sound bank' }, ...M.PILLS]) {
  const b = el('button', 'tray-pill', p.label); b.type = 'button'; b.dataset.pill = p.id; b.setAttribute('role', 'tab');
  b.addEventListener('click', () => { state.pill = p.id; render(); });
  pills.append(b);
}

async function load() { try { state.items = await M.all(); } catch { state.items = []; status.textContent = 'This browser blocks saved media (private window?): picks still work, they are just not kept.'; } }

// 🏦 Sound bank: CC0 effects shipped with the site (banks/sfx.json, built by scripts/tools/build-sfx-bank.mjs)
let bank = null;
const loadBank = async () => { if (!bank) bank = await fetch('/admin/banks/sfx.json').then((r) => r.json()).catch(() => ({ groups: [], items: [] })); return bank; };
const preview = new Audio(); preview.preload = 'none';
function renderBank() {
  grid.replaceChildren();
  for (const g of bank.groups) {
    grid.append(el('h4', 'tray-group', g));
    for (const it of bank.items.filter((x) => x.group === g)) {
      const on = state.bank === it.id;
      const tile = el('button', `tray-tile k-audio${on ? ' on' : ''}`); tile.type = 'button'; tile.dataset.bank = it.id;
      tile.setAttribute('aria-pressed', String(on));
      tile.setAttribute('aria-label', `${it.label}: ${it.title}, ${M.fmtDur(it.dur)}${on ? ', picked, playing' : ''}`);
      tile.append(el('span', 'tray-wave', '▂▅▇▅▃'), el('span', 'tray-name', it.label), el('span', 'tray-dur', `♪ ${M.fmtDur(it.dur)}`), el('span', 'tray-num', on ? '1' : ''));
      tile.addEventListener('click', () => {
        state.bank = on ? null : it.id;
        preview.pause();
        if (state.bank) { preview.src = it.src; preview.currentTime = 0; preview.play().catch(() => {}); }
        render(); grid.querySelector(`[data-bank="${it.id}"]`)?.focus();
      });
      grid.append(tile);
    }
  }
  empty.hidden = bank.items.length > 0; empty.textContent = 'The sound bank did not load.';
  useBtn.disabled = !state.bank; saveBtn.disabled = true; delBtn.disabled = true;
  useBtn.textContent = state.bank ? 'Use sound' : 'Use';
  status.textContent = state.bank ? `${bank.items.find((x) => x.id === state.bank).title} · CC0, free to use` : 'CC0 sound effects: tap to hear, then Use.';
}

function render() {
  for (const u of state.urls) URL.revokeObjectURL(u);
  state.urls = [];
  const t = target();
  picker.accept = PICKER_ACCEPT[t.accept];
  for (const b of pills.children) { b.hidden = b.dataset.pill === 'bank' && t.accept !== 'audio'; b.setAttribute('aria-selected', String(b.dataset.pill === state.pill)); }
  if (state.pill === 'bank' && t.accept === 'audio' && bank) { renderBank(); return; }
  if (state.pill === 'bank') state.pill = 'recent';
  const list = M.filterItems(state.items, state.pill, t.accept);
  state.order = state.order.filter((id) => state.items.some((it) => it.id === id));
  grid.replaceChildren();
  for (const it of list) {
    const n = state.order.indexOf(it.id) + 1;
    const tile = el('button', `tray-tile k-${it.kind}${n ? ' on' : ''}`); tile.type = 'button'; tile.dataset.id = it.id;
    tile.setAttribute('aria-pressed', String(!!n));
    tile.setAttribute('aria-label', `${it.name}${it.dur ? `, ${M.fmtDur(it.dur)}` : ''}${(() => { const f = it.kind !== 'audio' && M.aspectFit(it.w, it.h); return f ? (f.fit === 'fits' ? ', fits 9:16' : `, 9:16 crops ${f.cut}%`) : ''; })()}${it.saved ? ', saved' : ''}${n ? `, picked ${n}` : ''}`);
    if (it.thumb) { const img = el('img'); const u = URL.createObjectURL(it.thumb); state.urls.push(u); img.src = u; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; tile.append(img); }
    else tile.append(el('span', 'tray-wave', it.kind === 'audio' ? '▂▅▇▅▃▆▂' : it.kind === 'video' ? '🎬' : '🖼'));
    if (it.kind === 'audio') tile.append(el('span', 'tray-name', it.name));
    if (it.dur) tile.append(el('span', 'tray-dur', `${it.kind === 'audio' ? '♪ ' : ''}${M.fmtDur(it.dur)}`));
    const fit = it.kind !== 'audio' ? M.aspectFit(it.w, it.h) : null;
    if (fit) { const b = el('span', `tray-fit ${fit.fit}`, fit.fit === 'fits' ? '9:16 ✓' : `✂ ${fit.cut}%`); b.title = fit.fit === 'fits' ? 'Fills a 9:16 reel' : `A 9:16 reel crops ${fit.cut}% from the ${fit.side}`; tile.append(b); }
    if (it.saved) tile.append(el('span', 'tray-star', '★'));
    tile.append(el('span', 'tray-num', n ? String(n) : ''));
    tile.addEventListener('click', () => { state.order = M.nextPick(state.order, it.id, t.max); render(); grid.querySelector(`[data-id="${it.id}"]`)?.focus(); });
    grid.append(tile);
  }
  empty.hidden = list.length > 0;
  empty.textContent = state.items.length ? 'Nothing here for this filter.' : 'No media yet. Tap “＋ Phone gallery”, or share photos and videos to AI-Hive from your phone’s Gallery app.';
  const k = state.order.length;
  useBtn.disabled = !k; saveBtn.disabled = !k; delBtn.disabled = !k;
  useBtn.textContent = k ? `Use ${k}${t.max !== Infinity ? '' : ' in order'}` : 'Use';
  const allSaved = k && state.order.every((id) => state.items.find((x) => x.id === id)?.saved);
  saveBtn.textContent = allSaved ? '★ Saved' : '☆ Save';
}

function snap(mode) { sheet.classList.toggle('full', mode === 'full'); sheet.classList.toggle('half', mode !== 'full'); grab.setAttribute('aria-expanded', String(mode === 'full')); }

export async function open(inputId, { pill, preselect } = {}) {
  if (inputId) targetSel.value = inputId;
  state.pill = pill || (target().accept === 'audio' ? 'bank' : 'recent');
  state.bank = null;
  if (target().accept === 'audio') await loadBank();
  state.order = preselect || [];
  state.lastFocus = document.activeElement;
  status.textContent = '';
  backdrop.hidden = false; sheet.hidden = false; snap('half');
  document.documentElement.classList.add('tray-open');
  await load(); render();
  (pills.querySelector('[aria-selected="true"]') || addBtn).focus();
  M.fillThumbs().then(async () => { if (state.items.some((it) => it.needsThumb)) { await load(); render(); } }).catch(() => {});
}
export function close() {
  preview.pause();
  sheet.hidden = true; backdrop.hidden = true;
  document.documentElement.classList.remove('tray-open');
  for (const u of state.urls) URL.revokeObjectURL(u);
  state.urls = [];
  state.lastFocus?.focus?.();
}

addBtn.addEventListener('click', () => picker.click());
picker.addEventListener('change', async () => {
  const files = [...picker.files]; picker.value = '';
  if (!files.length) return;
  status.textContent = `Adding ${files.length} item(s)…`;
  let recs = [];
  try { recs = await M.addFiles(files, 'gallery'); await load(); }
  catch { recs = files.map((f, i) => ({ id: -1 - i, name: f.name, type: f.type, kind: M.kindOf(f.type, f.name), source: 'gallery', added: Date.now() + i, blob: f })); state.items = [...state.items, ...recs]; }
  const t = target();
  for (const r of recs) if (M.filterItems([r], 'recent', t.accept).length) state.order = M.nextPick(state.order, r.id, t.max);
  state.pill = 'gallery';
  status.textContent = `${recs.length} added${recs.length < files.length ? ` (${files.length - recs.length} not a photo, video or sound)` : ''}.`;
  render();
});
targetSel.addEventListener('change', () => { state.order = []; render(); });
closeBtn.addEventListener('click', close);
backdrop.addEventListener('click', close);
document.addEventListener('keydown', (e) => {
  if (sheet.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const f = [...sheet.querySelectorAll('button:not([disabled]), select')].filter((x) => x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
  else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
});
grab.addEventListener('click', () => snap(sheet.classList.contains('full') ? 'half' : 'full'));
let y0 = null;
grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; grab.setPointerCapture?.(e.pointerId); });
grab.addEventListener('pointerup', (e) => {
  if (y0 == null) return;
  const dy = e.clientY - y0; y0 = null;
  if (dy < -40) snap('full'); else if (dy > 60) { if (sheet.classList.contains('full')) snap('half'); else close(); }
});
saveBtn.addEventListener('click', async () => {
  const allSaved = state.order.every((id) => state.items.find((x) => x.id === id)?.saved);
  for (const id of state.order) if (id > 0) await M.update(id, { saved: !allSaved }).catch(() => {});
  await load(); render();
});
delBtn.addEventListener('click', async () => {
  const ids = state.order.filter((id) => id > 0);
  if (ids.length) await M.remove(ids).catch(() => {});
  state.items = state.items.filter((it) => !state.order.includes(it.id)); state.order = [];
  status.textContent = `${ids.length} removed from this phone's gallery cache (your phone's own photos are untouched).`;
  render();
});
useBtn.addEventListener('click', async () => {
  const t = target(); const inp = document.getElementById(t.input);
  if (state.pill === 'bank' && state.bank) {
    const it = bank.items.find((x) => x.id === state.bank);
    const blob = await fetch(it.src).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    if (!blob) { status.textContent = 'That sound did not download. Check the connection.'; return; }
    const f = new File([blob], `${it.id}.mp3`, { type: 'audio/mpeg' });
    M.addFiles([f], 'hive').then((recs) => recs[0] && M.update(recs[0].id, { saved: true })).catch(() => {});
    const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    close(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  const picks = state.order.map((id) => state.items.find((x) => x.id === id)).filter(Boolean);
  if (!inp || !picks.length) return;
  const dt = new DataTransfer();
  for (const it of picks.slice(0, t.max)) dt.items.add(M.toFile(it));
  inp.files = dt.files;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  close();
  (document.getElementById(t.anchor) || inp).scrollIntoView({ block: 'center', behavior: 'smooth' });
});

// ---------- a "🖼 Gallery" button next to every media input ----------
for (const t of TARGETS) {
  const b = el('button', 'gal-btn ghost', t.accept === 'audio' ? '🎵 Saved sounds' : '🖼 Gallery'); b.type = 'button';
  b.dataset.galFor = t.input;
  b.setAttribute('aria-label', `${t.accept === 'audio' ? 'Saved sounds' : 'Hive gallery'} for ${t.label}`);
  b.addEventListener('click', () => open(t.input));
  const inp = document.getElementById(t.input);
  (document.getElementById(t.anchor) || inp).insertAdjacentElement('afterend', b);
}
document.getElementById('gal-open')?.addEventListener('click', () => open(null));

// ---------- AI-Hive share target: register the admin service worker, open the tray after a share ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw-admin.js', { scope: '/admin/' }).catch(() => {});
const shared = Number(new URLSearchParams(location.search).get('shared'));
if (shared) {
  const panel = document.getElementById('panel');
  const go = async () => {
    history.replaceState(null, '', location.pathname + location.hash);
    await load();
    const newest = state.items.filter((it) => it.source === 'share').sort((a, b) => b.added - a.added).slice(0, Math.max(0, shared)).map((it) => it.id).reverse();
    await open(null, { pill: 'gallery', preselect: newest });
    status.textContent = shared > 0 ? `${shared} item(s) shared from your phone. Pick where they go, then Use.` : 'The share did not arrive. Try again from the Gallery app.';
  };
  if (!panel || !panel.hidden) go();
  else new MutationObserver((_, ob) => { if (!panel.hidden) { ob.disconnect(); go(); } }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
}

window.HiveTray = { open, close };
