#!/usr/bin/env node
// BD316 Studio PC worker: REST API + PWA host. Phone/admin connect over LAN or Tailscale with a token.
// Usage: node server.mjs [--port 8316] [--host 0.0.0.0] [--data DIR] [--assets "DIR1;DIR2"]
import http from 'node:http';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { id, readJson, writeJson } from './lib/util.mjs';
import { Queue } from './lib/jobs.mjs';
import { scanAssets, loadRegistry, lutThumb, referenceChart } from './lib/assets.mjs';
import { loadCube, textureBytes } from './lib/cube.mjs';
import { analyzeInputs, direct } from './lib/director.mjs';
import { validate, applyOps } from './lib/graph.mjs';
import { promptToOps, ollamaJson } from './lib/prompt.mjs';
import { scanFormats } from './lib/formats.mjs';
import { renderAspect, thumbnail, measureLoudness } from './lib/render.mjs';
import { fcpxml, edl, otio, srt } from './lib/export.mjs';
import { parseLyrics, parseWhisper } from './lib/lyrics.mjs';
import { reverseEngineer, fetchReference, templateOptions } from './lib/template.mjs';
import { socialMeta, hookTime, hivePayload } from './lib/social.mjs';
import { capabilities, separateStems, transcribe, track, applyTrack, alignLyrics, beatTrack, cutout } from './lib/tools.mjs';
import { analyzeMusic } from './lib/audio.mjs';
import { probe } from './lib/probe.mjs';
import { loadBrand } from './lib/brand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DATA = path.resolve(arg('data', process.env.STUDIO_DATA || path.join(os.homedir(), 'bd316-studio-data')));
const PORT = +arg('port', process.env.STUDIO_PORT || 8316);
const HOST = arg('host', process.env.STUDIO_HOST || '0.0.0.0');
const MAX_UPLOAD = +(process.env.STUDIO_MAX_UPLOAD_GB || 20) * 2 ** 30;
const P = (...a) => path.join(DATA, ...a);
const VERSION = JSON.parse(await readFile(path.join(here, 'package.json'), 'utf8')).version;

await mkdir(P('uploads'), { recursive: true }); await mkdir(P('projects'), { recursive: true });
const cfgFile = P('studio.config.json');
const cfg = await readJson(cfgFile, {});
cfg.token ||= process.env.STUDIO_TOKEN || randomBytes(18).toString('base64url');
const cliAssets = arg('assets', process.env.STUDIO_ASSETS);
if (cliAssets) cfg.assetDirs = cliAssets.split(/[;|]/).map((d) => path.resolve(d.trim())).filter(Boolean);
cfg.assetDirs ||= [];
cfg.hive ||= { url: '', token: '', mediaBaseUrl: '' };
await writeJson(cfgFile, cfg);

let registry = await loadRegistry(DATA);
const queue = new Queue(DATA); await queue.load();

// ---------- projects ----------
const projFile = (pid) => P('projects', pid, 'project.json');
const loadProject = async (pid) => { if (!/^[a-z0-9]+$/.test(pid)) return null; return readJson(projFile(pid), null); };
const saveProject = (p) => { p.updated = Date.now(); return writeJson(projFile(p.id), p); };
async function uploadPath(uid) {
  if (!/^[a-z0-9]+$/.test(uid)) throw httpErr(400, 'bad upload id');
  const f = (await readdir(P('uploads'))).find((n) => n.startsWith(`${uid}-`));
  if (!f) throw httpErr(404, `upload ${uid} not found`);
  return { path: P('uploads', f), name: f.slice(uid.length + 1) };
}

// ---------- jobs ----------
queue.on('sync', async (input, progress) => {
  registry = await scanAssets(input.dirs || cfg.assetDirs, DATA, { onProgress: (p) => progress(p * 0.95) });
  return { luts: registry.luts.length, sfx: registry.sfx.length, titles: registry.titles.length, fonts: registry.fonts, errors: registry.errors.length };
});

queue.on('direct', async (input, progress) => {
  const p = await loadProject(input.project);
  registry ||= await scanAssets(cfg.assetDirs, DATA);
  progress(0.02, 'analysing media');
  const files = [];
  for (const uid of p.inputs.uploads) files.push({ id: uid, ...(await uploadPath(uid)), sync: p.inputs.sync?.includes(uid) });
  const sources = await analyzeInputs(files, { onProgress: (x) => progress(0.05 + x * 0.55) });
  let words = [];
  const musicId = p.inputs.musicId || Object.values(sources).find((s) => s.kind === 'audio')?.id;
  const caps = await capabilities();
  let lyricSheet = null;
  if (p.inputs.lyrics) {
    const l = await uploadPath(p.inputs.lyrics), txt = await readFile(l.path, 'utf8');
    if (/\.txt$/i.test(l.name) || !/\[\d+:\d+|-->|"segments"/.test(txt)) lyricSheet = l.path; // plain sheet: align it to the vocals
    else words = parseLyrics(l.name, txt);
  }
  let stems = null;
  if (musicId && p.inputs.stems && caps.demucs) { progress(0.62, 'separating stems (Demucs)'); stems = await separateStems(sources[musicId].path, P('projects', p.id, 'stems')); }
  if (lyricSheet && musicId) {
    if (!caps.stablets) throw new Error('A plain lyric sheet needs timing: install stable-ts on the PC (pip install stable-ts) or upload .lrc/.srt');
    progress(0.7, 'aligning your lyric sheet (stable-ts)');
    words = parseWhisper(await alignLyrics(stems?.vocals || sources[musicId].path, lyricSheet, { lang: p.inputs.lang }));
  }
  if (!words.length && p.inputs.transcribe && caps.whisper) {
    const target = stems?.vocals || (musicId ? sources[musicId].path : Object.values(sources).find((s) => s.kind === 'video' && s.hasAudio)?.path);
    if (target) { progress(0.7, 'word timing (faster-whisper)'); words = parseWhisper(await transcribe(target, { lang: p.inputs.lang })); }
  }
  let tpl = {};
  if (p.inputs.templateId) { const t = await readJson(P('templates', `${p.inputs.templateId}.json`), null); if (t) tpl = templateOptions(t); }
  progress(0.8, 'directing');
  const g = await direct(sources, { ...tpl, beatTracker: caps.beatthis ? beatTrack : undefined, mode: p.inputs.mode || undefined, outputs: p.inputs.outputs?.length ? p.inputs.outputs : tpl.outputs, musicId, words, title: p.inputs.title, hook: p.inputs.hook, registry, targetLen: p.inputs.targetLen || tpl.targetLen, id: p.id, preferPacks: p.inputs.preferPacks });
  if (stems && g.music) g.music.stems = stems;
  // auto-reframe when the output shape differs from the footage
  const needsReframe = Object.values(sources).some((s) => s.kind === 'video' && g.outputs.some((a) => { const [aw, ah] = a.split(':').map(Number); return Math.abs(aw / ah - s.w / s.h) > 0.2; }));
  if (needsReframe && caps.opencv) {
    for (const s of Object.values(sources)) if (s.kind === 'video' && g.clips.some((c) => c.source === s.id)) {
      progress(0.85, `tracking subject in ${s.name}`); g.reframe = { method: 'opencv' }; applyTrack(g, s.id, await track(s.path));
    }
  } else if (needsReframe) g.reframe = { method: 'centre', note: 'install opencv-python-headless on the PC for face/subject tracking' };
  p.graph = validate(g); p.analysis = Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, { ...v, energy: undefined }]));
  p.history = []; p.status = 'ready';
  await saveProject(p);
  return { clips: g.clips.length, mode: g.mode, reason: g.reason, bpm: g.music?.bpm, lut: g.grade.why };
});

queue.on('render', async (input, progress) => {
  const p = await loadProject(input.project);
  const outputs = input.outputs?.length ? input.outputs : p.graph.outputs;
  const outDir = P('projects', p.id, 'out');
  const results = [];
  for (let i = 0; i < outputs.length; i++) {
    const a = outputs[i];
    const r = await renderAspect(p.graph, a, { dataDir: DATA, outDir, registry, quality: input.quality || 'final', name: 'edit', onProgress: (x) => progress((i + x) / outputs.length, null) });
    const thumb = r.file.replace(/\.mp4$/, '_thumb.jpg');
    const brand = await loadBrand(DATA);
    await thumbnail(r.file, Math.min(hookTime(p.graph), r.duration - 0.2), input.thumbText ?? p.inputs.title ?? '', thumb, { h: r.h, fontfile: path.join(brand.fonts.dir, 'Nunito-Black.ttf') });
    results.push({ aspect: a, file: path.basename(r.file), clean: r.clean ? path.basename(r.clean) : undefined, thumb: path.basename(thumb), duration: r.duration, ...(await measureLoudness(r.file)) });
  }
  p.renders = { ...(p.renders || {}), [input.quality || 'final']: results };
  await saveProject(p);
  return results;
});

queue.on('template', async (input, progress) => {
  progress(0.05, 'fetching reference');
  const file = input.url ? await fetchReference(input.url, P('templates', 'refs')) : (await uploadPath(input.upload)).path;
  progress(0.2, 'analysing cuts, beat, colour, motion');
  const t = await reverseEngineer(file);
  t.id = id(5); t.name = input.name || t.source; t.created = Date.now();
  await writeJson(P('templates', `${t.id}.json`), t);
  return t;
});

queue.on('stems', async (input, progress) => {
  const p = await loadProject(input.project);
  progress(0.1, 'Demucs running');
  const st = await separateStems(p.graph.sources[p.graph.music.source].path, P('projects', p.id, 'stems'));
  p.graph.music.stems = st;
  // re-label instrumental sections from the vocal stem (much better than the band-energy guess)
  if (st.vocals) {
    const v = await analyzeMusic(st.vocals);
    const curve = v.energyCurve;
    for (const s of p.graph.music.sections) { const seg = curve.slice(Math.floor(s.start * 4), Math.ceil(s.end * 4)); const e = seg.reduce((a, b) => a + b, 0) / Math.max(1, seg.length); s.instrumental = e < 0.12; if (s.instrumental && s.energy > 0.6) s.label = 'solo'; }
  }
  await saveProject(p);
  return st;
});

// ---------- HTTP ----------
function httpErr(code, msg) { const e = new Error(msg); e.code = code; return e; }
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
async function body(req, limit = 2e6) {
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw httpErr(413, 'body too large'); parts.push(c); }
  if (!n) return {};
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw httpErr(400, 'invalid JSON'); } // Buffers: keeps multi-byte UTF-8 (ă, ș, ț) intact
}
function authed(req, url) {
  const h = req.headers.authorization?.replace(/^Bearer\s+/i, '') || url.searchParams.get('t') || '';
  const a = Buffer.from(h), b = Buffer.from(cfg.token);
  return a.length === b.length && timingSafeEqual(a, b);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ass': 'text/plain; charset=utf-8', '.txt': 'text/plain' };

/** Static/media file with HTTP Range (phone video scrubbing). */
async function sendFile(req, res, file, { download } = {}) {
  let st; try { st = await stat(file); } catch { return send(res, 404, { error: 'not found' }); }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': file.startsWith(here) ? 'no-cache' : 'private, max-age=60' };
  if (download) headers['content-disposition'] = `attachment; filename="${path.basename(file).replace(/"/g, '')}"`;
  const m = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (m) {
    const start = m[1] ? +m[1] : st.size - +m[2], end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
    if (start >= st.size || start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    return pipeline(createReadStream(file, { start, end }), res).catch(() => {});
  }
  res.writeHead(200, { ...headers, 'content-length': st.size });
  return pipeline(createReadStream(file), res).catch(() => {});
}

const routes = [];
const route = (method, re, fn) => routes.push({ method, re, fn });

route('GET', /^\/api\/health$/, async () => ({ ok: true, name: 'bd316-studio', version: VERSION }));
route('GET', /^\/api\/capabilities$/, async () => ({ ...(await capabilities()), assetDirs: cfg.assetDirs, hive: !!(cfg.hive.url && cfg.hive.token) }));
route('POST', /^\/api\/upload$/, async (req, res, url) => {
  const name = (url.searchParams.get('name') || 'file').replace(/[^\w.\- ()]/g, '_').slice(-120);
  const len = +req.headers['content-length'] || 0;
  if (len > MAX_UPLOAD) throw httpErr(413, 'file too large');
  const uid = id(5), file = P('uploads', `${uid}-${name}`);
  let n = 0;
  req.on('data', (c) => { n += c.length; if (n > MAX_UPLOAD) req.destroy(httpErr(413, 'file too large')); });
  try { await pipeline(req, createWriteStream(file)); } catch (e) { await rm(file, { force: true }); throw e.code ? e : httpErr(400, 'upload interrupted'); }
  return { id: uid, name, bytes: n };
});
route('GET', /^\/api\/uploads\/([a-z0-9]+)$/, async (req, res, url, [uid]) => sendFile(req, res, (await uploadPath(uid)).path));

route('GET', /^\/api\/assets$/, async () => registry ? { ...registry, luts: registry.luts.map(({ file, ...l }) => l), sfx: registry.sfx.map(({ file, ...s }) => s), titles: registry.titles.map(({ file, ...t }) => t) } : { luts: [], sfx: [], titles: [], fonts: [], empty: true });
route('POST', /^\/api\/assets\/sync$/, async (req) => { const b = await body(req); if (b.dirs && !(Array.isArray(b.dirs) && b.dirs.every((d) => typeof d === 'string' && d.length < 500))) throw httpErr(400, 'dirs must be a list of folder paths'); if (b.dirs) { cfg.assetDirs = b.dirs.map((d) => path.resolve(d)); await writeJson(cfgFile, cfg); } return queue.add('sync', { dirs: cfg.assetDirs }); });
route('GET', /^\/api\/luts\/([a-f0-9]+)\/thumb$/, async (req, res, url, [lid]) => {
  const l = registry?.luts.find((x) => x.id === lid); if (!l) throw httpErr(404, 'LUT not found');
  const ref = url.searchParams.get('ref');
  let img = await referenceChart(DATA);
  if (ref) { const u = await uploadPath(ref); if (/\.(jpe?g|png|webp)$/i.test(u.name)) img = u.path; }
  return sendFile(req, res, await lutThumb(l, img, DATA));
});
route('GET', /^\/api\/luts\/([a-f0-9]+)\/data$/, async (req, res, url, [lid]) => {
  const l = registry?.luts.find((x) => x.id === lid); if (!l) throw httpErr(404, 'LUT not found');
  const c = await loadCube(l.file);
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'x-lut-size': String(c.size), 'access-control-expose-headers': 'x-lut-size', 'cache-control': 'private, max-age=86400' });
  res.end(Buffer.from(textureBytes(c)));
});

route('GET', /^\/api\/projects$/, async () => {
  const out = [];
  for (const d of await readdir(P('projects')).catch(() => [])) { const p = await loadProject(d); if (p) out.push({ id: p.id, title: p.inputs.title, status: p.status, mode: p.graph?.mode, updated: p.updated, renders: p.renders }); }
  return out.sort((a, b) => b.updated - a.updated);
});
route('POST', /^\/api\/projects$/, async (req) => {
  const b = await body(req);
  if (!Array.isArray(b.uploads) || !b.uploads.length) throw httpErr(400, 'uploads required');
  for (const u of b.uploads) await uploadPath(u);
  const p = { id: id(5), created: Date.now(), status: 'directing', inputs: { uploads: b.uploads, musicId: b.musicId, lyrics: b.lyrics, mode: b.mode, outputs: b.outputs, title: String(b.title || '').slice(0, 80), hook: b.hook === undefined ? undefined : String(b.hook).slice(0, 120), targetLen: b.targetLen, sync: b.sync || [], templateId: b.templateId, stems: !!b.stems, transcribe: b.transcribe !== false, lang: b.lang, preferPacks: b.preferPacks } };
  await saveProject(p);
  return { project: p.id, job: queue.add('direct', { project: p.id }, p.id) };
});
route('GET', /^\/api\/projects\/([a-z0-9]+)$/, async (req, res, url, [pid]) => { const p = await loadProject(pid); if (!p) throw httpErr(404, 'project not found'); const { history, ...light } = p; return { ...light, undo: history?.length || 0 }; });
route('PUT', /^\/api\/projects\/([a-z0-9]+)\/graph$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p) throw httpErr(404, 'project not found');
  const g = (await body(req, 2e7)).graph;
  g.sources = p.graph.sources; // sources are server-owned: the phone cannot point the renderer at other files
  (p.history ||= []).push(p.graph); p.history = p.history.slice(-20);
  p.graph = validate(g); await saveProject(p); return { graph: p.graph };
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/prompt$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p?.graph) throw httpErr(404, 'project not ready');
  const b = await body(req);
  const text = String(b.text || '').slice(0, 1000);
  const { ops, engine } = b.ops ? { ops: b.ops, engine: 'ui' } : await promptToOps(text, p.graph, registry, { preferRules: !!b.rules });
  if (!ops.length) return { ops, engine, log: ['Nothing I could map. Try: "flash the chorus", "Ultra Cyber LUT on the drop", "export 9:16 and 16:9".'], graph: p.graph };
  const before = structuredClone(p.graph);
  const { graph, log } = applyOps(structuredClone(p.graph), ops, registry);
  if (b.dryRun) return { ops, engine, log, graph: validate(graph) };
  (p.history ||= []).push(before); p.history = p.history.slice(-20);
  p.graph = validate(graph); p.prompts = [...(p.prompts || []), { text, ops, engine, at: Date.now() }].slice(-50);
  await saveProject(p);
  return { ops, engine, log, graph };
});
// picture layer: an uploaded PNG/JPG/WebP (sticker, extra logo, artwork, cut-out) placed on the video
route('POST', /^\/api\/projects\/([a-z0-9]+)\/layers$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p?.graph) throw httpErr(404, 'project not ready');
  const b = await body(req);
  const up = await uploadPath(String(b.upload || ''));
  const info = await probe(up.path);
  if (info.kind !== 'image') throw httpErr(400, 'layers take a picture (PNG, JPG or WebP)');
  const sid = `img${b.upload}`;
  const before = structuredClone(p.graph);
  p.graph.sources[sid] ||= { id: sid, kind: 'image', path: up.path, name: up.name, w: info.w, h: info.h, duration: 0 };
  const { graph, log } = applyOps(structuredClone(p.graph), [{ op: 'image', source: sid, pos: b.pos, width: b.width, start: b.start, duration: b.duration }], registry);
  (p.history ||= []).push(before); p.history = p.history.slice(-20);
  p.graph = validate(graph); await saveProject(p);
  return { graph: p.graph, log };
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/undo$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p?.history?.length) throw httpErr(400, 'nothing to undo');
  p.graph = p.history.pop(); await saveProject(p); return { graph: p.graph };
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/render$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p?.graph) throw httpErr(404, 'project not ready');
  const b = await body(req);
  return queue.add('render', { project: pid, quality: b.quality === 'preview' ? 'preview' : 'final', outputs: b.outputs, thumbText: b.thumbText }, pid);
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/stems$/, async (req, res, url, [pid]) => queue.add('stems', { project: pid }, pid));
route('GET', /^\/api\/projects\/([a-z0-9]+)\/out\/([\w.\-]+)$/, async (req, res, url, [pid, f]) => sendFile(req, res, P('projects', pid, 'out', path.basename(f)), { download: url.searchParams.has('dl') }));
route('GET', /^\/api\/projects\/([a-z0-9]+)\/export\/(fcpxml|edl|otio|srt|graph)$/, async (req, res, url, [pid, fmt]) => {
  const p = await loadProject(pid); if (!p?.graph) throw httpErr(404, 'project not ready');
  const name = (p.inputs.title || 'bd316-edit').replace(/[^\w\- ]/g, '').trim() || 'bd316-edit';
  const aspect = url.searchParams.get('aspect') || p.graph.outputs[0];
  const [text, ext, type] = fmt === 'fcpxml' ? [fcpxml(p.graph, { aspect, name, registry }), 'fcpxml', 'application/xml'] : fmt === 'edl' ? [edl(p.graph, { title: name }), 'edl', 'text/plain'] : fmt === 'otio' ? [otio(p.graph, { name }), 'otio', 'application/json'] : fmt === 'srt' ? [srt(p.graph), 'srt', 'text/plain'] : [JSON.stringify(p.graph, null, 2), 'json', 'application/json'];
  res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'content-disposition': `attachment; filename="${name}.${ext}"` });
  res.end(text);
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/social$/, async (req, res, url, [pid]) => {
  const p = await loadProject(pid); if (!p?.graph) throw httpErr(404, 'project not ready');
  const b = await body(req);
  p.social = await socialMeta(p.graph, { title: p.inputs.title, songTitle: b.songTitle || p.inputs.title });
  await saveProject(p); return p.social;
});
route('POST', /^\/api\/projects\/([a-z0-9]+)\/hive$/, async (req, res, url, [pid]) => {
  // Builds the hive draft; sends it only when the hive is configured AND the render has a public URL.
  const p = await loadProject(pid); const b = await body(req);
  const r = p?.renders?.final?.find((x) => x.aspect === b.aspect);
  if (!r) throw httpErr(400, 'render the final version first');
  if (!p.social) p.social = await socialMeta(p.graph, { title: p.inputs.title });
  const mediaUrl = b.mediaUrl || (cfg.hive.mediaBaseUrl ? `${cfg.hive.mediaBaseUrl.replace(/\/$/, '')}/${pid}/${r.file}` : '');
  const payload = hivePayload({ aspect: b.aspect, mediaUrl, meta: { ...p.social, caption: b.caption || p.social.caption }, when: b.when });
  if (!b.send || !cfg.hive.url || !cfg.hive.token || !mediaUrl) return { sent: false, payload, why: !mediaUrl ? 'upload the MP4 to Drive (or set hive.mediaBaseUrl) and paste its link' : !cfg.hive.url ? 'hive not configured in studio.config.json' : 'preview only' };
  const resp = await fetch(`${cfg.hive.url.replace(/\/$/, '')}/api/fans/admin/studio`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.hive.token}` }, body: JSON.stringify(payload) });
  return { sent: resp.ok, status: resp.status, response: await resp.text().then((t) => t.slice(0, 500)), payload };
});
route('POST', /^\/api\/uploads\/([a-z0-9]+)\/cutout$/, async (req, res, url, [uid]) => {
  // AI subject cut-out (rembg) of a photo -> new transparent PNG upload
  const u = await uploadPath(uid); if (!/\.(jpe?g|png|webp)$/i.test(u.name)) throw httpErr(400, 'photos only');
  if (!(await capabilities()).rembg) throw httpErr(501, 'install rembg on the PC: pip install "rembg[cpu]"');
  const nid = id(5); await cutout(u.path, P('uploads', `${nid}-${u.name.replace(/\.[^.]+$/, '')}-cutout.png`));
  return { id: nid };
});
route('POST', /^\/api\/templates$/, async (req) => { const b = await body(req); if (!b.url && !b.upload) throw httpErr(400, 'url or upload required'); return queue.add('template', { url: b.url, upload: b.upload, name: b.name }); });
route('GET', /^\/api\/templates$/, async () => { const out = []; for (const f of await readdir(P('templates')).catch(() => [])) if (f.endsWith('.json')) { const t = await readJson(P('templates', f), null); if (t) out.push({ id: t.id, name: t.name, bpm: t.bpm, avgShot: t.avgShot, cutsOnBeat: t.cutsOnBeat, palette: t.palette, duration: t.duration }); } return out; });
route('GET', /^\/api\/brand$/, async () => { const b = await loadBrand(DATA); return { ...b, logo: { ...b.logo, file: undefined }, fonts: { ...b.fonts, dir: undefined } }; });
route('GET', /^\/api\/brand\/logo$/, async (req, res) => sendFile(req, res, (await loadBrand(DATA)).logo.file));
route('GET', /^\/api\/sfx\/([a-f0-9]+)\/audio$/, async (req, res, url, [sid]) => { const s = registry?.sfx.find((x) => x.id === sid); if (!s) throw httpErr(404, 'SFX not found'); return sendFile(req, res, s.file); });
let formatsCache = null;
route('GET', /^\/api\/formats$/, async (req, res, url) => { if (!formatsCache || url.searchParams.has('refresh')) formatsCache = await scanFormats(cfg.assetDirs || [], P('cache', 'formats')); return formatsCache; });
// AI bots on the phone call the PC's local LLM (Ollama) through here; 503 when Ollama is off.
route('POST', /^\/api\/ai\/chat$/, async (req) => {
  const b = await body(req);
  if (typeof b.system !== 'string' || typeof b.user !== 'string' || b.system.length > 8000 || b.user.length > 16000) throw httpErr(400, 'system and user text required');
  const out = await ollamaJson(b.system, b.user);
  if (!out) throw httpErr(503, 'local AI (Ollama) is not running on the PC');
  return out;
});
route('GET', /^\/api\/jobs$/, async () => queue.list());
route('GET', /^\/api\/jobs\/([a-z0-9]+)$/, async (req, res, url, [jid]) => queue.get(jid) || Promise.reject(httpErr(404, 'job not found')));
route('POST', /^\/api\/jobs\/([a-z0-9]+)\/cancel$/, async (req, res, url, [jid]) => queue.cancel(jid));
route('GET', /^\/api\/events$/, async (req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  res.write('retry: 3000\n\n');
  const off = queue.subscribe((j) => res.write(`data: ${JSON.stringify({ id: j.id, type: j.type, project: j.project, status: j.status, progress: j.progress, error: j.error, result: j.status === 'done' ? j.result : undefined, msg: j.log.at(-1) })}\n\n`));
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { off(); clearInterval(ping); });
  return 'stream';
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    // CORS: lets the site admin page (another origin) call the worker with the token
    res.setHeader('access-control-allow-origin', req.headers.origin || '*');
    res.setHeader('access-control-allow-headers', 'authorization, content-type, range');
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer'); // media URLs carry the token: never leak it in Referer
    if (req.method === 'OPTIONS') return res.end();
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname !== '/api/health' && !authed(req, url)) return send(res, 401, { error: 'token required' });
      for (const r of routes) {
        const m = req.method === r.method && url.pathname.match(r.re);
        if (!m) continue;
        const out = await r.fn(req, res, url, m.slice(1));
        if (!res.headersSent && out !== undefined && out !== 'stream') send(res, 200, out);
        return;
      }
      return send(res, 404, { error: 'no such route' });
    }
    // brand kit files (font, logo) are public assets of the band's site
    if (url.pathname.startsWith('/brand/')) {
      const f = path.join(here, 'brand', path.basename(decodeURIComponent(url.pathname)));
      if (/\.(ttf|png|svg)$/.test(f)) return sendFile(req, res, f);
      return send(res, 404, { error: 'not found' });
    }
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.join(here, 'public', path.normalize(rel));
    if (!file.startsWith(path.join(here, 'public') + path.sep)) return send(res, 403, { error: 'forbidden' });
    if (file.endsWith('.html')) {
      res.setHeader('content-security-policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: data: https://storage.googleapis.com; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
    }
    return sendFile(req, res, file);
  } catch (e) {
    if (!res.headersSent) send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message });
  }
});

// long phone uploads over Wi-Fi: no whole-request timeout (Node's default is 5 minutes); idle sockets still time out
server.requestTimeout = 0;
server.headersTimeout = 60e3;
const stop = () => { console.log('stopping: finishing open requests'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
server.listen(PORT, HOST, async () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`BD316 Studio ${VERSION} on port ${PORT}  (data: ${DATA})`);
  for (const ip of ['localhost', ...ips]) console.log(`  open on phone: http://${ip}:${PORT}/#t=${cfg.token}`);
  console.log(`  asset folders: ${cfg.assetDirs.join(' ; ') || '(none yet: pass --assets "G:/My Drive/da vinci plugins")'}`);
  if (!registry || (cfg.assetDirs.length && registry.dirs?.join() !== cfg.assetDirs.join())) queue.add('sync', { dirs: cfg.assetDirs });
});
export { server };
