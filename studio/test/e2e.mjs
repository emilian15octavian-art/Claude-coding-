// End-to-end: start a worker, make synthetic media, run the full phone flow over HTTP and check results.
// node test/e2e.mjs  (needs ffmpeg; ~3-6 min on a laptop CPU)
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runOk, FFMPEG } from '../lib/util.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-e2e-'));
const M = path.join(tmp, 'media');
await runOk('mkdir', ['-p', M]);
const ff = (...a) => runOk(FFMPEG, ['-v', 'error', '-y', ...a]);
console.log('making synthetic media in', M);
// 120 BPM: kick every beat, snare on 2 and 4, louder "chorus" 20-35 s
await ff('-f', 'lavfi', '-i', "aevalsrc='(0.9*sin(2*PI*55*mod(t,0.5))*exp(-18*mod(t,0.5)))*(1+0.8*gt(t,20)*lt(t,35))+0.35*(random(0)-0.5)*exp(-25*mod(t-0.25,0.5))*gte(mod(t,1),0.5)+0.2*sin(2*PI*220*t)*gt(t,10)':s=44100:d=45", '-ac', '2', path.join(M, 'song.wav'));
await ff('-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=30:d=30', '-f', 'lavfi', '-i', 'sine=f=300:d=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-c:a', 'aac', '-shortest', path.join(M, 'city_night.mp4'));
await ff('-f', 'lavfi', '-i', 'mandelbrot=s=1280x720:r=30', '-t', '20', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', path.join(M, 'fire.mp4'));
await ff('-f', 'lavfi', '-i', 'gradients=s=1080x1350:d=1', '-frames:v', '1', path.join(M, 'band.jpg'));
await writeFile(path.join(M, 'song.lrc'), '[00:20.00]Fire in the city night\n[00:24.00]We never needed a label\n[00:28.00]Loud and free\n[00:32.00]Grace in the noise\n');

const PORT = 18000 + Math.floor(Math.random() * 1000), TOKEN = 'e2e-token-' + Date.now();
const srv = spawn(process.execPath, [path.join(here, '..', 'server.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', path.join(tmp, 'data')], { env: { ...process.env, STUDIO_TOKEN: TOKEN }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.on('data', (d) => /port/.test(d) && r()));
const B = `http://127.0.0.1:${PORT}`;
const api = async (p, o = {}) => { const r = await fetch(B + p, { ...o, headers: { authorization: `Bearer ${TOKEN}`, ...(o.json ? { 'content-type': 'application/json' } : {}) }, body: o.json ? JSON.stringify(o.json) : o.body }); const t = await r.text(); if (!r.ok) throw new Error(`${p} ${r.status} ${t}`); try { return JSON.parse(t); } catch { return t; } };
const wait = async (job) => { for (;;) { const j = await api(`/api/jobs/${job.id}`); if (j.status === 'done') return j; if (j.status === 'failed') throw new Error(`${job.type}: ${j.error}`); await new Promise((r) => setTimeout(r, 1000)); } };
const up = async (f) => (await api(`/api/upload?name=${encodeURIComponent(f)}`, { method: 'POST', body: await readFile(path.join(M, f)) })).id;
const t0 = Date.now();
try {
  assert.equal((await fetch(`${B}/api/projects`)).status, 401, 'API must require the token');
  const ids = { song: await up('song.wav'), a: await up('city_night.mp4'), b: await up('fire.mp4'), img: await up('band.jpg'), lrc: await up('song.lrc') };
  // wait for the first asset sync (built-in looks + SFX)
  for (let i = 0; i < 60 && !(await api('/api/assets')).luts.length; i++) await new Promise((r) => setTimeout(r, 1000));
  const assets = await api('/api/assets');
  assert.ok(assets.luts.length >= 5 && assets.sfx.length >= 4, 'built-in assets');

  // 1) music video, beat-cut, lyrics, two formats incl. a custom size
  const { project, job } = await api('/api/projects', { method: 'POST', json: { uploads: [ids.song, ids.a, ids.b, ids.img], musicId: ids.song, lyrics: ids.lrc, mode: 'mv', outputs: ['9:16', '720x720'], title: 'E2E SONG' } });
  const d = await wait(job);
  console.log('directed:', d.result);
  let p = await api(`/api/projects/${project}`);
  assert.equal(p.graph.mode, 'mv'); assert.ok(p.graph.music.bpm > 110 && p.graph.music.bpm < 130, `bpm ${p.graph.music.bpm}`);
  assert.ok(p.graph.clips.length > 10, 'beat-cut shots'); assert.ok(p.graph.words.length > 10, 'lyric words');

  // 2) prompt-to-edit (rules engine; Ollama is used automatically when running on the PC)
  const pr = await api(`/api/projects/${project}/prompt`, { method: 'POST', json: { rules: true, text: 'Make the chorus hits flash with Mono Punch LUT, add heavy kinetic lyrics in the center, speed ramp the guitar solo, hook "No label. No budget." at the top for 3s, cta "bleedingdebts316.com" at the end in gold, text "PSALM 150" at 25% 40% small' } });
  console.log('prompt:', pr.log);
  assert.ok(pr.ops.some((o) => o.op === 'setLut') && pr.ops.some((o) => o.op === 'flash') && pr.ops.filter((o) => o.op === 'text').length === 3);
  const undo = await api(`/api/projects/${project}/undo`, { method: 'POST' });
  assert.ok(!undo.graph.overlays.some((o) => o.text === 'PSALM 150'), 'undo works');
  await api(`/api/projects/${project}/prompt`, { method: 'POST', json: { rules: true, text: pr.ops ? 'flash the chorus with Mono Punch LUT, hook "No label. No budget." at the top for 3s, text "PSALM 150" at 25% 40% small, add whooshes on cuts' : '' } });

  // 3) render both outputs (preview quality keeps CI fast), check loudness + files
  const r = await wait(await api(`/api/projects/${project}/render`, { method: 'POST', json: { quality: 'preview' } }));
  console.log('renders:', r.result);
  for (const o of r.result) { assert.ok(Math.abs(o.lufs + 14) <= 1.5, `loudness ${o.lufs}`); assert.ok(o.truePeak <= -0.5, `true peak ${o.truePeak}`); }
  const vid = await fetch(`${B}/api/projects/${project}/out/${r.result[0].file}?t=${TOKEN}`, { headers: { range: 'bytes=0-99' } });
  assert.equal(vid.status, 206, 'range requests for phone scrubbing');

  // 4) exports for DaVinci Resolve
  const x = await api(`/api/projects/${project}/export/fcpxml`); assert.match(x, /<fcpxml version="1.10">/); assert.match(x, /asset-clip/);
  const e = await api(`/api/projects/${project}/export/edl`); assert.match(e, /^TITLE:/); assert.match(e, /FROM CLIP NAME/);
  const o = await api(`/api/projects/${project}/export/otio`); assert.equal(o.OTIO_SCHEMA, 'Timeline.1');
  const s = await api(`/api/projects/${project}/export/srt`); assert.match(s, /-->/);

  // 5) social copy + hive draft (never sent without a media link and hive config)
  const so = await api(`/api/projects/${project}/social`, { method: 'POST', json: {} });
  assert.ok(so.hooks.length >= 3 && so.caption.includes('bleedingdebts316.com'));

  // 6) reverse-engineer a reference video into a template, then use it for a short
  const tj = await wait(await api('/api/templates', { method: 'POST', json: { upload: ids.a, name: 'ref' } }));
  assert.ok(tj.result.cuts && tj.result.palette, 'template analysis');
  const short = await api('/api/projects', { method: 'POST', json: { uploads: [ids.a], mode: 'short', targetLen: 12, outputs: ['9:16'], templateId: tj.result.id } });
  const sd = await wait(short.job);
  assert.equal(sd.result.mode, 'short');
  console.log(`\nE2E PASS in ${Math.round((Date.now() - t0) / 1000)} s. Files in ${tmp}`);
} finally { srv.kill(); }
