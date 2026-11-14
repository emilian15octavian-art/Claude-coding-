// Diagnoses the Clipper's fast engine in the test browser: is it available, can it open and render a file?
/* global ClipFast */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { chromium } from 'playwright';
const pub = path.resolve('public'), src = process.argv[2];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = p === '/src.mp4' ? src : path.join(pub, p.endsWith('/') ? p + 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--no-sandbox'] }); const p = await b.newPage();
p.on('console', (m) => console.log('console:', m.text().slice(0, 300))); p.on('pageerror', (e) => console.log('pageerror:', e.message));
await p.goto(`http://127.0.0.1:${srv.address().port}/tools/clipper/`);
console.log(await p.evaluate(async () => {
  const out = { secure: isSecureContext, VideoEncoder: typeof VideoEncoder };
  try { out.available = await ClipFast.available(); } catch (e) { out.availErr = String(e); }
  try {
    const blob = await (await fetch('/src.mp4')).blob(); const file = new File([blob], 'src.mp4', { type: 'video/mp4' });
    const h = await ClipFast.open(file); out.duration = h.duration; out.audioOk = h.audioOk; out.vcodec = h.video.codec; out.acodec = h.audio?.codec;
    const t0 = performance.now(); const env = await ClipFast.envelope(h, 0.25); out.envLen = env?.length; out.envMs = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const res = await ClipFast.render(h, { start: 20, len: 10, P: { w: 720, h: 1280 }, fit: 'fill', fx: 0.5, punch: true, bar: true, hook: null, captions: [], capY: () => 900, kbps: 3500 });
    out.renderMs = Math.round(performance.now() - t1); out.size = res.size;
  } catch (e) { out.err = String(e && e.stack || e).slice(0, 600); }
  return out;
}));
await b.close(); srv.close();
