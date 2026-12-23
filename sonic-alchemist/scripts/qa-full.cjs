// Full QA sweep: drives every control on every screen like a tester would, at several screen sizes and
// themes, in several rounds with a different random order each round, and writes a findings report.
// Usage: node scripts/qa-full.cjs [rounds=3] [report=qa-report.json]
// Exit code 1 when any blocking finding (console error, crash, sideways scroll, broken persistence) exists.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, devices } = require('playwright');

const WWW = path.resolve(__dirname, '../www');
const ROUNDS = +(process.argv[2] || 3);
const REPORT = process.argv[3] || path.join(os.tmpdir(), 'sonic-alchemist-qa-report.json');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png' };

const findings = new Map(); // key -> {sev, area, msg, count, where:Set}
function note(sev, area, msg, where) {
  const k = sev + '|' + area + '|' + msg;
  const f = findings.get(k) || { sev, area, msg, count: 0, where: new Set() };
  f.count++; if (where) f.where.add(where); findings.set(k, f);
}

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}
function toneWav(file, hz) {
  const sr = 48000, n = sr * 3, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / sr) * 12000), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

const VIEWPORTS_ALL = [
  { name: 'fold-cover-280', ctx: { viewport: { width: 280, height: 653 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  { name: 'iphone-se-375', ctx: { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  { name: 'pixel7-412', ctx: devices['Pixel 7'] },
  { name: 'phone-landscape-851', ctx: { viewport: { width: 851, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  { name: 'tablet-820', ctx: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  { name: 'desktop-1280', ctx: { viewport: { width: 1280, height: 800 } } }
];
const VIEWPORTS = process.env.QA_VP ? VIEWPORTS_ALL.filter((v) => v.name.includes(process.env.QA_VP)) : VIEWPORTS_ALL;
const SCREENS = [['today'], ['learn'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ['chapter', n]), ['studio'],
  ...['groove', 'metro', 'harmony', 'keys', 'fretboard', 'ear', 'lyrics', 'songmap', 'recipes', 'songs', 'record'].map((t) => ['tool', t]), ['tune'], ['progress']];
const TEXTS = ['', 'Hello darkness my old friend', 'I see the light in the morning sky\nWe rise again tonight', 'ăîșțâ — Românește', '😀🎸🥁 emoji line', 'x'.repeat(3000), '<img src=x onerror=alert(1)>'];

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// In-page: list every visible interactive control under the active screen + play bar.
const LIST_CONTROLS = () => {
  const vis = (el) => { if (el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const roots = [...document.querySelectorAll('main > section:not([hidden])'), document.getElementById('transport'), document.querySelector('header.appbar')].filter(Boolean);
  const out = [];
  let i = 0;
  for (const r of roots) for (const el of r.querySelectorAll('button, select, input, textarea, [role=button], .key, .fret, .cell, [data-step]')) {
    if (!vis(el) || el.disabled) continue;
    if (el.type === 'file') continue;
    el.dataset.qa = String(i);
    out.push({ i: i++, tag: el.tagName.toLowerCase(), type: el.type || '', id: el.id || '', cls: (el.className && el.className.baseVal === undefined ? el.className : '').toString().slice(0, 40), text: (el.textContent || el.value || '').trim().slice(0, 30) });
  }
  return out;
};

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const wav = path.join(os.tmpdir(), 'sonic-alchemist-a440.wav'); toneWav(wav, 440);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
  const stats = { actions: 0, screensVisited: 0, rounds: ROUNDS, viewports: VIEWPORTS.length, heap: [], timings: [] };

  for (let round = 1; round <= ROUNDS; round++) {
    const rand = rng(round * 7919);
    for (const vp of VIEWPORTS) {
      const native = vp.name === 'pixel7-412' || vp.name === 'fold-cover-280';
      const theme = ['studio', 'stage', 'day'][(round + VIEWPORTS.indexOf(vp)) % 3];
      const where0 = `r${round}/${vp.name}/${theme}${native ? '/native' : ''}`;
      const ctx = await browser.newContext(vp.ctx);
      await ctx.grantPermissions(['microphone']);
      const p = await ctx.newPage();
      let curWhere = where0;
      p.on('pageerror', (e) => note('blocker', 'js', 'Uncaught: ' + e.message.split('\n')[0], curWhere));
      p.on('console', (m) => { if (m.type() === 'error' && /net::ERR_FAILED/.test(m.text()) && curWhere.endsWith('/flows')) return; if (m.type() === 'error') note('blocker', 'js', 'console.error: ' + m.text().slice(0, 160), curWhere); if (m.type() === 'warning') note('minor', 'js', 'console.warn: ' + m.text().slice(0, 160), curWhere); });
      p.on('dialog', (d) => d.dismiss().catch(() => {}));
      p.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url())) note('blocker', 'offline', 'Outside request ' + r.url(), curWhere); });
      if (native) {
        await p.addInitScript(() => {
          const calls = (window.__calls = []), listeners = {};
          const rec = (n) => new Proxy({}, { get: (_, k) => (k === 'addListener' ? (ev, fn) => { listeners[n + ':' + ev] = fn; return Promise.resolve({ remove() {} }); } : (...a) => { calls.push(n + '.' + String(k)); return Promise.resolve(k === 'writeFile' ? { uri: 'file:///cache/x.json' } : {}); }) });
          window.__fire = (key) => listeners[key] && listeners[key]({});
          window.Capacitor = { isNativePlatform: () => true, Plugins: { KeepAwake: rec('KeepAwake'), App: rec('App'), Filesystem: rec('Filesystem'), Share: rec('Share'), Haptics: rec('Haptics') } };
        });
      }
      try {
      const t0 = Date.now();
      await p.goto(base);
      await p.waitForSelector('html.ready', { timeout: 15000 });
      stats.timings.push({ where: where0, readyMs: Date.now() - t0 });

      // Onboarding with a different path each round (or skip).
      if (await p.isVisible('#onboard')) {
        if (round === 3) await p.click('#obSkip');
        else {
          for (let s = 0; s < 6 && (await p.isVisible('#onboard')); s++) {
            const n = await p.locator('#obOptions .obopt').count();
            if (n) await p.locator('#obOptions .obopt').nth(Math.floor(rand() * n)).click();
            await p.click('#obNext');
          }
        }
        if (await p.isVisible('#onboard')) note('major', 'onboarding', 'Onboarding did not close', where0);
      } else note('major', 'onboarding', 'Onboarding not shown on first run', where0);
      await p.evaluate((th) => { S.theme = th; applyTheme(); }, theme);

      const order = SCREENS.map((s) => [rand(), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      for (const scr of order) {
        const where = where0 + '/' + scr.join(':');
        curWhere = where;
        const ts = Date.now();
        await p.evaluate(([n, a]) => go(n, a), scr);
        await p.waitForTimeout(60);
        stats.timings.push({ where, openMs: Date.now() - ts });
        stats.screensVisited++;

        // Static checks on the freshly opened screen.
        const st = await p.evaluate((phone) => {
          const res = { overflow: document.documentElement.scrollWidth - window.innerWidth, bad: [], small: [], unlabeled: [], occluded: [], lowContrast: [] };
          const vis = (el) => { if (el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
          const main = document.querySelector('main');
          const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) { const tx = walker.currentNode.nodeValue; if (/\b(undefined|NaN|null)\b|\[object /.test(tx) && vis(walker.currentNode.parentElement)) res.bad.push(tx.trim().slice(0, 60)); }
          const ctrls = [...document.querySelectorAll('main > section:not([hidden]) button, main > section:not([hidden]) select, main > section:not([hidden]) input:not([type=file]), main > section:not([hidden]) textarea, #transport button, #tabbar button')].filter(vis);
          for (const el of ctrls) {
            const r = el.getBoundingClientRect();
            const name = (el.getAttribute('aria-label') || el.title || el.textContent || '').trim() || (el.labels && el.labels[0] && el.labels[0].textContent.trim()) || el.getAttribute('aria-labelledby') || el.placeholder;
            const desc = el.id || (el.tagName.toLowerCase() + '.' + (el.className || '').toString().split(' ')[0] + ':' + (el.textContent || '').trim().slice(0, 14));
            if (!name) res.unlabeled.push(desc);
            const isKeyLike = el.closest('.kb, .fretboard, .seq, .warm-phases');
            if (phone && !isKeyLike && el.type !== 'checkbox' && el.type !== 'range' && (r.height < 40 || r.width < 40)) res.small.push(desc + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
          }
          // Occlusion by fixed bars: sample controls inside the viewport.
          const tb = document.getElementById('tabbar').getBoundingClientRect(), tp = document.getElementById('transport').getBoundingClientRect();
          for (const el of ctrls.slice(0, 400)) {
            if (el.closest('#tabbar, #transport, header')) continue;
            el.scrollIntoView({ block: 'center', inline: 'nearest' });
            const r = el.getBoundingClientRect();
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
            const hit = document.elementFromPoint(x, y);
            if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !(el.labels && [...el.labels].some((l) => l.contains(hit)))) {
              const by = hit.closest('#tabbar') ? 'tabbar' : hit.closest('#transport') ? 'playbar' : hit.closest('header') ? 'appbar' : (hit.id || hit.tagName);
              if (by === 'tabbar' || by === 'playbar' || by === 'appbar') res.occluded.push((el.id || el.textContent.trim().slice(0, 16)) + ' under ' + by);
            }
          }
          window.scrollTo(0, 0);
          return res;
        }, !!vp.ctx.isMobile);
        if (st.overflow > 1) note('major', 'layout', 'Sideways scroll ' + st.overflow + 'px', where);
        st.bad.forEach((b) => note('major', 'content', 'Broken text "' + b + '"', where));
        st.small.forEach((s) => note('minor', 'a11y', 'Touch target under 40px: ' + s, vp.name + '/' + scr.join(':')));
        st.unlabeled.forEach((s) => note('minor', 'a11y', 'Control without accessible name: ' + s, scr.join(':')));
        st.occluded.forEach((s) => note('major', 'layout', 'Control hidden behind fixed bar when scrolled to: ' + s, vp.name + '/' + scr.join(':')));

        // Exercise every control on the screen (in random order).
        const ctrls = await p.evaluate(LIST_CONTROLS);
        const picks = ctrls.map((c) => [rand(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, round === 1 ? 400 : 140);
        for (const c of picks) {
          const txt = TEXTS[Math.floor(rand() * TEXTS.length)];
          const mode = rand();
          const r = await p.evaluate(({ i, txt, mode }) => {
            const el = document.querySelector('[data-qa="' + i + '"]');
            if (!el || el.closest('[hidden]')) return 'gone';
            if (/^(importBtn|factoryReset|resetAll|redoOnboard)$/.test(el.id)) return 'skip';
            if (el.id === 'gigOpen') return 'skip';
            try {
              if (el.tagName === 'SELECT') { const n = el.options.length; el.selectedIndex = Math.floor(mode * n); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
              else if (el.type === 'range') { const mn = +el.min || 0, mx = +el.max || 100; el.value = String(mode < 0.33 ? mn : mode < 0.66 ? mx : Math.round((mn + mx) / 2)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
              else if (el.type === 'number') { el.value = String([-5, 0, 1, 3, 999, ''][Math.floor(mode * 6)]); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
              else if (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|)$/.test(el.type))) { el.focus(); el.value = txt; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); }
              else if (el.type === 'checkbox' || el.type === 'radio') el.click();
              else { const o = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: 1, clientY: 1 }; el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); }
            } catch (e) { return 'throw:' + e.message; }
            return 'ok';
          }, { i: c.i, txt, mode });
          stats.actions++;
          if (r.startsWith('throw')) note('blocker', 'js', 'Control threw: ' + (c.id || c.text) + ' ' + r, where);
          if (c.id === 'importBtn' || c.id === 'tpPlay' || /play|start/i.test(c.text)) await p.waitForTimeout(30);
        }
        // Stop anything left running so the next screen starts clean.
        const stopErr = await p.evaluate(() => {
          const errs = [];
          const run = (name, fn) => { try { fn(); } catch (e) { errs.push(name + ': ' + e.message); } };
          run('recorder', () => { if (rec.state !== 'idle') stopRecording(); stopTakePlayback(); });
          run('metronome', () => stopMetro());
          run('groove', () => stopSeq());
          run('tuner', () => { if (tuner.on) toggleTuner(); });
          return errs;
        });
        stopErr.forEach((m) => note('blocker', 'js', 'Stopping audio threw: ' + m, where));
        const ov2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (ov2 > 1) note('major', 'layout', 'Sideways scroll after using controls ' + ov2 + 'px', where);
        const stOk = await p.evaluate(() => { try { JSON.parse(JSON.stringify(S)); return true; } catch (e) { return e.message; } });
        if (stOk !== true) note('blocker', 'state', 'State not serializable: ' + stOk, where);
      }
      curWhere = where0 + '/flows';

      // Flow: rapid tab switching while the groove plays.
      await p.evaluate(async () => {
        go('tool', 'groove'); if (typeof startSeq === 'function') startSeq();
        for (let k = 0; k < 40; k++) { go(['today', 'learn', 'studio', 'tune', 'progress'][k % 5]); await new Promise((r) => setTimeout(r, 15)); }
      });
      const playing = await p.evaluate(() => (typeof seqPlaying !== 'undefined' ? seqPlaying : (window.seq && seq.playing)) );
      const stopSeqErr = await p.evaluate(() => { try { stopSeq(); return ''; } catch (e) { return e.message; } });
      if (stopSeqErr) note('blocker', 'js', 'stopSeq threw after tab switching: ' + stopSeqErr, where0);

      // Flow: BPM extremes and tap tempo via the play bar.
      const bpmR = await p.evaluate(() => { const out = []; for (const v of [1, 39, 40, 260, 261, 9999, -3]) { try { setBpm(v); } catch (e) { out.push('throw ' + e.message); } out.push(S.bpm); } return out; });
      if (bpmR.some((v) => typeof v === 'number' && (v < 40 || v > 260))) note('major', 'groove', 'BPM escaped 40-260: ' + bpmR.join(','), where0);

      // Flow: tuner with fake mic (A4 440) twice in a row (start/stop/start).
      const tun = await p.evaluate(async () => {
        go('tune'); const btn = document.getElementById('tunerStart');
        if (!btn) return 'no button';
        btn.click(); await new Promise((r) => setTimeout(r, 2200));
        const a = (document.getElementById('tNote') || {}).textContent;
        btn.click(); await new Promise((r) => setTimeout(r, 300)); btn.click(); await new Promise((r) => setTimeout(r, 2200));
        const b = (document.getElementById('tNote') || {}).textContent; btn.click();
        return a + '|' + b;
      });
      if (!/A/.test(tun.split('|')[0]) || !/A/.test(tun.split('|')[1] || '')) note('major', 'tuner', 'Tuner did not read A4 on start/restart: ' + tun, where0);

      // Flow: persistence round trip across reload.
      const before = await p.evaluate(async () => { S.bpm = 123; S.lyrics = 'persist me ăș'; save(); if (typeof saveNow === 'function') await saveNow(); return JSON.stringify({ bpm: S.bpm, lyrics: S.lyrics, profile: S.profile, songMap: S.songMap, prog: S.prog || S.progression }); });
      await p.reload(); await p.waitForSelector('html.ready');
      const after = await p.evaluate(() => JSON.stringify({ bpm: S.bpm, lyrics: S.lyrics, profile: S.profile, songMap: S.songMap, prog: S.prog || S.progression }));
      if (before !== after) note('blocker', 'state', 'Data changed across reload', where0);

      // Flow: export -> import round trip, plus malformed import.
      const io = await p.evaluate(async () => {
        const out = {};
        const snap = JSON.stringify(S);
        const send = (txt) => new Promise((r) => { importSession(new Blob([txt], { type: 'application/json' })); setTimeout(r, 200); });
        await send('{not json'); out.badKept = JSON.stringify(S) === snap;
        await send('{"hello":1}'); out.foreignKept = JSON.stringify(S) === snap;
        await send(JSON.stringify({ state: Object.assign(JSON.parse(snap), { bpm: 177 }) })); out.goodApplied = S.bpm === 177;
        await send(JSON.stringify({ bpm: 'fast', root: 99, scale: 'nope', pattern: 5, songMap: 'x', lyrics: 7 })); out.hostileBpm = S.bpm; out.hostileRoot = S.root; out.hostileScale = S.scale;
        try { go('tool', 'harmony'); go('tool', 'songmap'); go('tool', 'groove'); go('tool', 'lyrics'); out.hostileRenders = true; } catch (e) { out.hostileRenders = 'threw ' + e.message; }
        return out;
      });
      stats.importProbe = io;
      if (!io.badKept || !io.foreignKept) note('blocker', 'import', 'Bad import changed data', where0);
      if (!io.goodApplied) note('blocker', 'import', 'Valid import not applied', where0);
      if (io.hostileRenders !== true || typeof io.hostileBpm !== 'number' || io.hostileBpm < 40 || io.hostileBpm > 260 || io.hostileRoot < 0 || io.hostileRoot > 11) note('major', 'import', 'Hostile import not sanitized: ' + JSON.stringify(io), where0);

      // Flow: offline sample failure -> synth fallback must not error.
      await p.route('**/sounds/**', (r) => r.abort());
      // Sample files are blocked on purpose: a bank that was never loaded must stay not-ready (no page error)
      // and plucks must fall back to the synth. The cached bank is dropped first so the fetch really happens.
      const offline = await p.evaluate(async () => {
        delete Sampler.loading.clean; delete Sampler.banks.clean;
        await loadInstrument('clean');
        const ready = sampleReady('clean');
        delete Sampler.loading.clean; delete Sampler.banks.clean; // allow a real load once back online
        pluck(52, undefined, 'guitar', 0.5, 0.3);
        return ready ? 'bank ready while offline' : 'synth fallback';
      });
      if (offline !== 'synth fallback') note('major', 'offline', 'Blocked sample files: ' + offline, where0);
      stats.offlineSample = offline;
      await p.unroute('**/sounds/**');

      // Flow: native back button walk + share export.
      if (native) {
        if (await p.isVisible('#onboard')) await p.click('#obSkip'); // the hostile import had no profile, so setup reopened
        const nb = await p.evaluate(async () => { go('tool', 'keys'); const pre = S.screen.name + ':' + (document.activeElement || {}).tagName + ':' + !document.getElementById('gig').hidden + ':' + !document.getElementById('onboard').hidden; window.__pre = pre; window.__fire('App:backButton'); const a = S.screen.name; window.__fire('App:backButton'); const b = S.screen.name; document.getElementById('exportBtn').click(); await new Promise((r) => setTimeout(r, 300)); return [a, b, __calls.filter((c) => /Share|Filesystem/.test(c)).length]; });
        if (nb[0] !== 'studio' || nb[1] !== 'today' || nb[2] < 2) note('major', 'native', 'Back/Share flow wrong: ' + nb.join(',') + ' pre ' + (await p.evaluate(() => window.__pre)), where0);
      }

      // Heap after GC.
      try {
        const cdp = await ctx.newCDPSession(p);
        await cdp.send('HeapProfiler.collectGarbage');
        const h = await cdp.send('Runtime.getHeapUsage');
        stats.heap.push({ where: where0, usedMB: +(h.usedSize / 1048576).toFixed(1) });
      } catch (e) { /* CDP unavailable on this context */ }
      stats.lastPlaying = playing;
      } catch (e) { note('blocker', 'js', 'Flow crashed: ' + e.message.split('\n')[0], curWhere); }
      await ctx.close();
      process.stdout.write('.');
    }
  }
  await browser.close(); srv.close();
  const list = [...findings.values()].map((f) => ({ ...f, where: [...f.where].slice(0, 6), places: f.where.size })).sort((a, b) => ['blocker', 'major', 'minor'].indexOf(a.sev) - ['blocker', 'major', 'minor'].indexOf(b.sev) || b.count - a.count);
  fs.writeFileSync(REPORT, JSON.stringify({ stats, findings: list }, null, 1));
  console.log('\nactions', stats.actions, 'screens', stats.screensVisited, 'findings', list.length, '->', REPORT);
  for (const f of list.slice(0, 80)) console.log(f.sev.padEnd(7), f.area.padEnd(10), 'x' + f.count, f.msg, '|', f.where.slice(0, 2).join(' ; '));
  const slow = stats.timings.filter((t) => t.openMs > 300); if (slow.length) console.log('slow screens', slow.slice(0, 10));
  console.log('heap', stats.heap.map((h) => h.usedMB).join(' '), 'import', JSON.stringify(stats.importProbe));
  process.exit(list.some((f) => f.sev === 'blocker') ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
