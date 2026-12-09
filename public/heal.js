/* Bleeding Debts 316 · self-healing safeguard, on every page. Small, dependency-free, nothing personal sent.
   1. Repairs broken saved data: any of the site's own localStorage entries that no longer parse is removed, so a
      corrupted game save, fan pass or setting can never break a page again.
   2. Repairs a stale offline copy: if the site's own scripts or styles fail to load (usually an old cached version
      after an update), it clears the offline cache and reloads once (never in a loop).
   3. Tells the hive: script errors, repairs and stuck game controls are reported anonymously (message, page, build;
      no name, no IP stored, at most 3 per page view) to /api/heal, where the 🩹 Medic bot groups them and gets them
      fixed. Pattern from open-source error trackers (Sentry, TrackJS, Bugsnag), reduced to what this site needs. */
// 0. One public address (DIP, 9 Dec 2026): the workers.dev address stays on for the admin tools, bots and
//    webhooks, but a person who opens it (or www.) in a browser tab is moved to bleedingdebts316.com, same page,
//    query and hash. Saved progress travels along: browsers keep localStorage per address, so the site's own entries
//    (fan pass, game saves, settings) ride in the URL hash once and are written on arrival, never over newer ones.
//    Left alone: /admin/ (saved login), the installed app (it lives on its own address and must not be thrown out of
//    its window), automated test browsers, and branch previews (other *.workers.dev names).
(() => {
  const l = location; const OWN = /^(bd316|blogpop|react:|theme$|domWelcomed)/; const TAG = '#bd316carry=';
  const appMode = (self.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches)
    || navigator.standalone === true || document.referrer.startsWith('android-app://');
  const old = l.hostname === 'claude-coding.bleedingdebts316.workers.dev' || l.hostname === 'www.bleedingdebts316.com';
  if (old && !/^\/admin\//.test(l.pathname) && !navigator.webdriver && !appMode) {
    let carry = '';
    try {
      const saved = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && OWN.test(k)) saved[k] = localStorage.getItem(k); }
      const packed = encodeURIComponent(JSON.stringify({ s: saved, h: l.hash }));
      if (Object.keys(saved).length && packed.length < 200000) carry = TAG + packed;
    } catch (e) { carry = ''; console.warn('bd316: saved progress could not be carried to the new address', e); }
    l.replace(`https://bleedingdebts316.com${l.pathname}${l.search}${carry || l.hash}`);
    return;
  }
  if (l.hash.startsWith(TAG)) {
    try {
      const { s = {}, h = '' } = JSON.parse(decodeURIComponent(l.hash.slice(TAG.length)));
      for (const [k, v] of Object.entries(s)) if (OWN.test(k) && typeof v === 'string' && localStorage.getItem(k) === null) localStorage.setItem(k, v);
      history.replaceState(history.state, '', `${l.pathname}${l.search}${typeof h === 'string' && h.startsWith('#') ? h : ''}`);
    } catch (e) { console.warn('bd316: carried progress could not be read', e); history.replaceState(history.state, '', `${l.pathname}${l.search}`); }
  }
})();
(() => {
  if (window.__heal) return;
  const PREFIX = /^(bd316|blogpop|react:|theme$|domWelcomed)/;
  let sent = 0; const seen = new Set();
  const TRANSITION = /transition was (skipped|aborted)|^skipped viewtransition/i; // never a bare "viewtransition": "startViewTransition is not a function" is a real bug for the Medic
  const isTransitionNoise = (r, m) => TRANSITION.test(m) || (/^(AbortError|InvalidStateError|TimeoutError)$/.test(r?.name || '') && /transition/i.test(m));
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
    if (e.message && !TRANSITION.test(e.message)) report('error', `${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno || 0}`);
  }, true);
  addEventListener('unhandledrejection', (e) => {
    const m = String(e.reason?.message || e.reason || 'promise rejected');
    if (/dynamically imported module|Loading chunk|Importing a module script failed/i.test(m)) return healReload(m);
    // the browser skips the page-change animation on quick taps or hidden tabs: harmless, not a crash
    // (AbortError "Transition was skipped", InvalidStateError "Transition was aborted because of invalid state",
    // TimeoutError): the page itself is fine, so these are never reported as crashes
    if (isTransitionNoise(e.reason, m)) { e.preventDefault(); return; }
    report('rejection', m);
  });
  // page-change animations (View Transitions API: CSS @view-transition between pages, document.startViewTransition
  // inside a page, or one the browser starts itself): every transition's promises get a handler, so a skipped or
  // aborted animation (quick taps, hidden tab, a page without the opt-in) never surfaces as an uncaught error. The
  // animation still plays where supported; with reduced motion it is skipped and the new content simply appears.
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const tame = (vt) => {
    if (!vt || vt.__tamed) return vt;
    try { vt.__tamed = true; } catch { /* frozen */ }
    for (const p of [vt.ready, vt.finished, vt.updateCallbackDone]) { try { p?.catch?.(() => {}); } catch { /* not a promise */ } }
    if (calm()) { try { vt.skipTransition?.(); } catch { /* already done */ } }
    return vt;
  };
  for (const ev of ['pagereveal', 'pageswap']) addEventListener(ev, (e) => tame(e.viewTransition));
  try {
    const start = document.startViewTransition;
    if (typeof start === 'function' && !start.__tamed) {
      const wrapped = function (...args) { return tame(start.apply(this, args)); };
      wrapped.__tamed = true; document.startViewTransition = wrapped;
    }
  } catch { /* read-only */ }

  // 3. stuck game controls the stabiliser had to free (games page)
  addEventListener('pagehide', () => { const s = window.__stab; if (s?.stuck > 0) report('input-stuck', `freed ${s.stuck} stuck control(s)`, { n: s.stuck }); });

  window.__heal = { report };
})();
