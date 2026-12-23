/* =====================================================================
   SESSION: wake lock, export / import, refresh, boot
   ===================================================================== */
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plug = (n) => (window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins[n] : null);
let wakeLock = null, wantWake = false;
function updateWake() {
  const on = !!wakeLock; $('wakeBadge').textContent = 'Awake: ' + (on ? 'ON' : 'OFF');
  $('wakeBadge').className = 'badge ' + (on ? 'ok' : ''); $('wakeBtn').setAttribute('aria-pressed', String(on)); $('wakeBtn').classList.toggle('on', on);
}
async function setWake(on, quiet) {
  wantWake = on;
  const say = (m) => { if (!quiet) toast(m); };
  if (on && NATIVE && plug('KeepAwake')) {
    try { await plug('KeepAwake').keepAwake(); wakeLock = { native: true, release: () => plug('KeepAwake').allowSleep() }; say('Screen will stay awake.'); }
    catch (e) { wantWake = false; say('Keep-awake failed: ' + (e.message || e)); }
  } else if (on) {
    if (!('wakeLock' in navigator)) { say('Screen Wake Lock is not supported in this browser.'); wantWake = false; updateWake(); return; }
    try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; updateWake(); }); say('Screen will stay awake.'); }
    catch (e) { wantWake = false; say('Wake Lock refused: ' + (e.message || e.name)); }
  } else if (wakeLock) { try { await wakeLock.release(); } catch (e) { ignoreErr(e); } wakeLock = null; }
  updateWake();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantWake && !wakeLock) setWake(true); });
async function nativeExport(name, json) {
  const fs = plug('Filesystem'), sh = plug('Share');
  const res = await fs.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
  await sh.share({ title: 'Sonic Alchemist session', text: 'The Sonic Alchemist session backup', url: res.uri, dialogTitle: 'Save or send your session' });
}
function initNative() {
  if (!NATIVE) return;
  document.body.classList.add('native');
  $('importFile').removeAttribute('accept');
  const app = plug('App');
  if (app) {
    app.addListener('backButton', () => {
      if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { document.activeElement.blur(); return; }
      if (!$('onboard').hidden) { finishOnboard(true); return; }
      if (!$('gig').hidden) { closeGig(); return; }
      if (!goBack()) app.exitApp();
    });
    app.addListener('pause', () => {
      saveNow();
      if (tuner.on) toggleTuner();
      if (seq.playing) stopSeq();
      if (metro.on) stopMetro();
      if (rec.state !== 'idle') stopRecording();
      stopTakePlayback();
      stopBand(); stopAllVoices();
      if (ctx && ctx.state === 'running') ctx.suspend().then(updateAudioBadge).catch(() => {});
    });
  }
}
function exportSession() {
  const data = { app: 'The Sonic Alchemist', key: STORE_KEY, version: STATE_VERSION, exportedAt: new Date().toISOString(), state: S };
  const fname = 'sonic-alchemist-session-' + new Date().toISOString().slice(0, 10) + '.json';
  if (NATIVE && plug('Filesystem') && plug('Share')) { nativeExport(fname, JSON.stringify(data, null, 2)).catch((e) => { if (!/cancel/i.test(String(e && e.message))) toast('Export failed: ' + (e.message || e)); }); return; }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = el('a', { href: url, download: 'sonic-alchemist-session-' + new Date().toISOString().slice(0, 10) + '.json' });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Session exported.');
}
function importSession(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const obj = JSON.parse(rd.result), st = obj && obj.state ? obj.state : obj;
      if (!st || typeof st !== 'object' || !('bpm' in st)) throw new Error('not a Sonic Alchemist session file');
      if (st.v && st.v > STATE_VERSION) throw new Error('file is from a newer version');
      stopSeq(); S = mergeState(st); LANG = S.lang || LANG; refreshAll(); save(); toast('Session imported.');
    } catch (e) { toast('Import failed: ' + e.message); }
  };
  rd.readAsText(file);
}
function refreshAll() {
  updateSpell();
  // Re-render only the chapters that have been built; the others build from S when first opened.
  if (chInited.has(2)) { syncCh2Controls(); renderSeqGrid(); }
  if (chInited.has(3)) { $('rootSel').value = String(S.root); $('scaleSel').value = S.scale; renderScale(); renderDeck(); renderProgression(); }
  renderProgTarget();
  if (chInited.has(9)) { renderMetro(); renderSongs(); renderTakes(); renderEar(); }
  if (chInited.has(4)) { $('timbreSel').value = S.timbre; $('voicingSel').value = S.voicing; $('bassOnChk').checked = S.bassOn; setSustain(S.sustain); }
  if (chInited.has(5)) { $('extChk').checked = S.extended; $('labelSel').value = S.fretLabel; renderTuningSel(); }
  if (chInited.has(4) || chInited.has(5)) renderChordSelects();
  if (chInited.has(4)) { highlightKeyboard(); renderVoicingInfo(); }
  if (chInited.has(5)) { renderFretboard(); renderCoach(); }
  pluckCache.clear();
  if (chInited.has(6)) {
    $('a4Sel').value = String(S.a4); renderRefButtons();
    wu.running = false; clearInterval(wu.timer); wu.base = S.warmup.elapsed || 0; $('wuStart').textContent = wu.base > 0 && wu.base < WU_TOTAL ? '▶ Resume' : '▶ Start'; $('wuStart').classList.remove('on');
    $('rangeSel').value = S.glideRange; renderWarmup();
    $('lyricIn').value = S.lyrics; analyzeLyrics();
  }
  if (chInited.has(7)) { $('smBpm').value = S.bpm; $('smMeter').value = S.meter; $('smPresetSel').value = S.smPreset; renderRecipe(); renderSongMap(); }
  if (chInited.has(1)) renderAuthChecks();
  if (chInited.has(8)) renderCurriculum();
  refreshShell();
  go(S.screen.name, S.screen.arg, { keepScroll: true });
  if (!S.profile) showOnboard();
  save();
}
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 200));
async function boot() {
  await loadState();
  LANG = S.lang || ((navigator.language || '').toLowerCase().startsWith('ro') ? 'ro' : 'en'); S.lang = LANG;
  updateSpell(); applyTheme(); applyI18n();
  initShell();
  $('wakeBtn').addEventListener('click', () => setWake(!wakeLock));
  $('exportBtn').addEventListener('click', exportSession);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importSession(f); e.target.value = ''; });
  updateWake(); updateAudioBadge(); initNative();
  go(S.screen.name, S.screen.arg, { keepScroll: true });
  if (!S.profile) showOnboard();
  if (migratedFromV1) { toast(t('migrated')); save(); }
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  // Build the remaining chapters one at a time while the phone is idle, so opening them later is instant.
  setTimeout(() => { const queue = [2, 6, 3, 4, 5, 7, 8, 1]; const nextOne = () => { const n = queue.shift(); if (n === undefined) return; if (!chInited.has(n)) ensureCh(n); idle(nextOne); }; idle(nextOne); }, 1500);
  document.documentElement.classList.add('ready');
}
boot();
