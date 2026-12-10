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
async function setWake(on) {
  wantWake = on;
  if (on && NATIVE && plug('KeepAwake')) {
    try { await plug('KeepAwake').keepAwake(); wakeLock = { native: true, release: () => plug('KeepAwake').allowSleep() }; toast('Screen will stay awake.'); }
    catch (e) { wantWake = false; toast('Keep-awake failed: ' + (e.message || e)); }
  } else if (on) {
    if (!('wakeLock' in navigator)) { toast('Screen Wake Lock is not supported in this browser.'); wantWake = false; updateWake(); return; }
    try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; updateWake(); }); toast('Screen will stay awake.'); }
    catch (e) { wantWake = false; toast('Wake Lock refused: ' + (e.message || e.name)); }
  } else if (wakeLock) { try { await wakeLock.release(); } catch (e) {} wakeLock = null; }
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
      if (S.chapter > 1) showChapter(S.chapter - 1); else app.exitApp();
    });
    app.addListener('pause', () => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
      if (tuner.on) toggleTuner();
      if (seq.playing) stopSeq();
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
      stopSeq(); S = mergeState(st); refreshAll(); save(); toast('Session imported.');
    } catch (e) { toast('Import failed: ' + e.message); }
  };
  rd.readAsText(file);
}
function refreshAll() {
  updateSpell();
  syncCh2Controls(); renderSeqGrid();
  $('rootSel').value = String(S.root); $('scaleSel').value = S.scale; renderScale(); renderDeck(); renderProgression(); renderProgTarget();
  $('timbreSel').value = S.timbre; $('voicingSel').value = S.voicing; $('bassOnChk').checked = S.bassOn; setSustain(S.sustain);
  $('extChk').checked = S.extended; $('labelSel').value = S.fretLabel; renderTuningSel();
  renderChordSelects(); highlightKeyboard(); renderVoicingInfo(); renderFretboard(); renderCoach();
  $('a4Sel').value = String(S.a4); pluckCache.clear(); renderRefButtons();
  wu.running = false; clearInterval(wu.timer); wu.base = S.warmup.elapsed || 0; $('wuStart').textContent = wu.base > 0 && wu.base < WU_TOTAL ? '▶ Resume' : '▶ Start'; $('wuStart').classList.remove('on');
  $('rangeSel').value = S.glideRange; renderWarmup();
  $('lyricIn').value = S.lyrics; analyzeLyrics();
  $('smBpm').value = S.bpm; $('smMeter').value = S.meter; $('smPresetSel').value = S.smPreset; renderRecipe(); renderSongMap();
  renderAuthChecks(); renderCurriculum();
  showChapter(S.chapter, true);
  save();
}
function boot() {
  loadState(); updateSpell();
  initCh1(); initCh2(); initCh3(); initCh4(); initCh5(); initCh6(); initCh7(); initCh8();
  document.querySelectorAll('#chapNav button').forEach((b) => b.addEventListener('click', () => showChapter(b.dataset.ch)));
  $('chapNav').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const n = clamp(S.chapter + (e.key === 'ArrowRight' ? 1 : -1), 1, 8); showChapter(n); document.querySelector('#chapNav button[data-ch="' + n + '"]').focus();
  });
  $('wakeBtn').addEventListener('click', () => setWake(!wakeLock));
  $('exportBtn').addEventListener('click', exportSession);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importSession(f); e.target.value = ''; });
  updateWake(); updateAudioBadge(); initNative();
  showChapter(S.chapter, true);
  window.addEventListener('pagehide', () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} });
}
boot();
