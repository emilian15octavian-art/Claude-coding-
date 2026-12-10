// Smoke test: loads www/index.html in Chromium twice (plain browser, then phone with a fake Capacitor bridge)
// and fails on any console error, missing element id, network request or broken native hook.
const path = require('path');
const { chromium, devices } = require('playwright');
const url = 'file://' + path.resolve(__dirname, '../www/index.html');
let failed = false;
const fail = (m) => { failed = true; console.error('FAIL:', m); };
(async () => {
  const b = await chromium.launch();
  for (const mode of ['browser', 'native']) {
    const ctx = await b.newContext(mode === 'native' ? devices['Pixel 7'] : { viewport: { width: 1200, height: 900 } });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) fail(mode + ' network request ' + r.url()); });
    if (mode === 'native') {
      await p.addInitScript(() => {
        const calls = (window.__calls = []), listeners = {};
        const rec = (n) => new Proxy({}, { get: (_, k) => (k === 'addListener' ? (ev, fn) => { listeners[n + ':' + ev] = fn; return Promise.resolve({ remove() {} }); } : (...a) => { calls.push(n + '.' + String(k)); return Promise.resolve(k === 'writeFile' ? { uri: 'file:///cache/x.json' } : {}); }) });
        window.__fire = (key) => listeners[key] && listeners[key]({});
        window.Capacitor = { isNativePlatform: () => true, Plugins: { KeepAwake: rec('KeepAwake'), App: rec('App'), Filesystem: rec('Filesystem'), Share: rec('Share') } };
      });
    }
    await p.goto(url);
    const missing = await p.evaluate(() => { const src = [...document.scripts].map((s) => s.textContent).join('\n'); return [...new Set([...src.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]))].filter((id) => !document.getElementById(id)); });
    if (missing.length) fail(mode + ' missing ids ' + missing);
    for (let c = 1; c <= 8; c++) { await p.click(`#chapNav button[data-ch="${c}"]`); if (!(await p.isVisible('#ch' + c))) fail(mode + ' chapter ' + c + ' not visible'); }
    await p.click('#chapNav button[data-ch="2"]'); await p.click('#playBtn'); await p.waitForTimeout(800); await p.click('#stopBtn');
    await p.click('#chapNav button[data-ch="3"]'); await p.click('#progQuick'); await p.click('#progSend');
    if (mode === 'native') {
      const w = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (w > 1) fail('phone layout scrolls sideways by ' + w + 'px');
      const small = await p.evaluate(() => [...document.querySelectorAll('#ch3 button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).length);
      if (small) fail(small + ' tap targets under 40px');
      await p.click('#wakeBtn'); await p.waitForTimeout(100);
      if ((await p.textContent('#wakeBadge')) !== 'Awake: ON') fail('native keep-awake did not turn on');
      await p.click('#exportBtn'); await p.waitForTimeout(100);
      await p.evaluate(() => window.__fire('App:backButton'));
      const ch = await p.evaluate(() => document.querySelector('section.chapter.active').id);
      if (ch !== 'ch2') fail('back button went to ' + ch + ' instead of ch2');
      const calls = await p.evaluate(() => window.__calls);
      for (const c of ['KeepAwake.keepAwake', 'Filesystem.writeFile', 'Share.share']) if (!calls.includes(c)) fail('native call missing: ' + c);
      await p.screenshot({ path: path.resolve(__dirname, '../screenshots/phone-harmonic-map.png') });
    }
    if (errs.length) fail(mode + ' errors: ' + errs.join(' | '));
    console.log(mode, 'checked');
    await ctx.close();
  }
  await b.close();
  if (failed) process.exit(1);
  console.log('SMOKE TEST PASSED');
})();
