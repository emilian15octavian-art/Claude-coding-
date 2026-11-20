/* Bleeding Debts 316 · self-healing safeguard, on every page. Small, dependency-free, nothing personal sent.
   1. Repairs broken saved data: any of the site's own localStorage entries that no longer parse is removed, so a
      corrupted game save, fan pass or setting can never break a page again.
   2. Repairs a stale offline copy: if the site's own scripts or styles fail to load (usually an old cached version
      after an update), it clears the offline cache and reloads once (never in a loop).
   3. Tells the hive: script errors, repairs and stuck game controls are reported anonymously (message, page, build;
      no name, no IP stored, at most 3 per page view) to /api/heal, where the 🩹 Medic bot groups them and gets them
      fixed. Pattern from open-source error trackers (Sentry, TrackJS, Bugsnag), reduced to what this site needs. */
(() => {
  if (window.__heal) return;
  const PREFIX = /^(bd316|blogpop|react:|theme$|domWelcomed)/;
  let sent = 0; const seen = new Set();
  const report = (kind, msg, extra = {}) => {
    const key = `${kind}|${msg}`; if (seen.has(key) || sent >= 3) return; seen.add(key); sent++;
    let session = 0; try { session = Number(sessionStorage.getItem('bd316heal:n') || 0); if (session >= 10) return; sessionStorage.setItem('bd316heal:n', String(session + 1)); } catch { /* private mode */ }
    const body = JSON.stringify({ kind, msg: String(msg).slice(0, 180), page: location.pathname.slice(0, 80), ...extra });
    try { if (navigator.sendBeacon) navigator.sendBeacon('/api/heal', new Blob([body], { type: 'application/json' })); else fetch('/api/heal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); } catch { /* offline */ }
  };

  // 1. broken saved data
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i); if (!k || !PREFIX.test(k)) continue;
      const v = localStorage.getItem(k); if (v == null || !/^[[{"]/.test(v.trim())) continue; // plain strings are fine
      try { JSON.parse(v); } catch { localStorage.removeItem(k); report('repair-storage', k); }
    }
  } catch { /* storage blocked */ }

  // 2. a part of the site that failed to load → clear the offline copy and reload once
  const healReload = async (what) => {
    try { if (sessionStorage.getItem('bd316healed')) return; sessionStorage.setItem('bd316healed', '1'); } catch { return; }
    report('repair-reload', what);
    try { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); } catch { /* no cache api */ }
    try { const regs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((regs || []).map((r) => r.update())); } catch { /* no sw */ }
    setTimeout(() => location.reload(), 300);
  };
  addEventListener('error', (e) => {
    const t = e.target;
    if (t && t !== window && (t.tagName === 'SCRIPT' || (t.tagName === 'LINK' && t.rel === 'stylesheet'))) {
      const url = t.src || t.href || ''; if (url.startsWith(location.origin)) healReload(url.replace(location.origin, ''));
      return;
    }
    if (e.message) report('error', `${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno || 0}`);
  }, true);
  addEventListener('unhandledrejection', (e) => {
    const m = String(e.reason?.message || e.reason || 'promise rejected');
    if (/dynamically imported module|Loading chunk|Importing a module script failed/i.test(m)) return healReload(m);
    // the browser skips the page-change animation on quick taps or hidden tabs: harmless, not a crash
    if (e.reason?.name === 'AbortError' && /transition was skipped/i.test(m)) { e.preventDefault(); return; }
    report('rejection', m);
  });
  // page-change animation (CSS @view-transition): handle its promises so a skipped animation is never an error
  for (const ev of ['pagereveal', 'pageswap']) addEventListener(ev, (e) => { const vt = e.viewTransition; if (vt) for (const p of [vt.ready, vt.finished, vt.updateCallbackDone]) p?.catch?.(() => {}); });

  // 3. stuck game controls the stabiliser had to free (games page)
  addEventListener('pagehide', () => { const s = window.__stab; if (s?.stuck > 0) report('input-stuck', `freed ${s.stuck} stuck control(s)`, { n: s.stuck }); });

  window.__heal = { report };
})();
