#!/usr/bin/env node
// Fireshare (GPL-3.0, https://github.com/fireshare-app/fireshare) on your own PC, this computer only.
// start | stop | status | --self-test
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

// 1.10.2-lite, published 18 Dec 2026. Pinned by digest: the image cannot change under us.
const IMAGE = 'shaneisrael/fireshare:1.10.2-lite@sha256:d1b7a9129d32009dd7527302d5a561bf4729badeae61a041e81b4a94f6fccaea';
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function needDocker() {
  try { docker('info', '--format', '{{.ServerVersion}}'); }
  catch { console.error('Docker is not running. Open Docker Desktop, wait until it says "running", then try again.'); process.exit(1); }
}

function run({ home, name, port, scan }) {
  for (const d of ['data', 'processed', 'videos', 'images']) mkdirSync(join(home, d), { recursive: true });
  const pwFile = join(home, 'password.txt');
  if (!existsSync(pwFile)) writeFileSync(pwFile, randomBytes(18).toString('base64url') + '\n', { mode: 0o600 });
  const password = readFileSync(pwFile, 'utf8').trim();
  try { docker('rm', '-f', name); } catch { /* was not there */ }
  const ids = process.getuid ? ['-e', `PUID=${process.getuid() || 1000}`, '-e', `PGID=${process.getgid() || 1000}`] : [];
  docker('run', '-d', '--name', name, '-p', `127.0.0.1:${port}:80`, ...ids,
    '-e', 'ADMIN_USERNAME=dip', '-e', `ADMIN_PASSWORD=${password}`,
    '-e', 'ENABLE_LIVE_STREAMING=false', '-e', 'ENABLE_TRANSCODING=false', '-e', `MINUTES_BETWEEN_VIDEO_SCANS=${scan}`,
    ...['data', 'processed', 'videos', 'images'].flatMap((d) => ['-v', `${join(home, d)}:/${d}`]), IMAGE);
  return { password, pwFile, url: `http://127.0.0.1:${port}` };
}

async function until(fn, seconds) {
  for (let i = 0; i < seconds; i++) { try { const v = await fn(); if (v) return v; } catch { /* not up yet */ } await sleep(1000); }
  return null;
}

async function selfTest() {
  const home = mkdtempSync(join(tmpdir(), 'fireshare-test-')), name = 'bd316-fireshare-selftest';
  const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) throw new Error(what); };
  try {
    mkdirSync(join(home, 'videos'));
    const file = join(home, 'videos', 'test.mp4');
    // the image carries its own ffmpeg, so the test needs nothing but Docker
    docker('run', '--rm', '--entrypoint', 'ffmpeg', '-v', `${join(home, 'videos')}:/out`, IMAGE, '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '/out/test.mp4');
    if (process.getuid?.() === 0) execFileSync('chown', ['-R', '1000:1000', home]);
    const { url, password } = run({ home, name, port: 8398, scan: 1 });
    if (process.getuid?.() === 0) execFileSync('chown', ['-R', '1000:1000', home]);
    const login = (username, pass) => fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: pass }) });
    const ok = await until(async () => { const r = await login('dip', password); return r.ok && r; }, 90);
    check(ok, 'starts and accepts the generated password');
    check((await login('admin', 'admin')).status === 401, 'the public default login admin/admin is refused');
    check(docker('port', name).split('\n').every((l) => l.includes('127.0.0.1:')), 'reachable from this computer only');
    const cookie = ok.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const id = await until(async () => (await (await fetch(`${url}/api/videos?sort=updated_at+desc`, { headers: { cookie } })).json()).videos[0]?.video_id, 100);
    check(id, 'finds the video and gives it its own link');
    const sha = (b) => createHash('sha256').update(b).digest('hex');
    const back = Buffer.from(await (await fetch(`${url}/api/video?id=${id}`, { headers: { cookie } })).arrayBuffer());
    check(sha(back) === sha(readFileSync(file)), 'the original comes back byte for byte');
    console.log('fireshare self-test passed');
  } finally {
    try { docker('rm', '-f', name); } catch { /* never started */ }
    rmSync(home, { recursive: true, force: true });
  }
}

const cmd = process.argv[2], name = 'fireshare', home = join(homedir(), 'Fireshare');
if (!['start', 'stop', 'status', '--self-test'].includes(cmd)) { console.log('node scripts/fireshare/fireshare.mjs start | stop | status | --self-test'); process.exit(cmd ? 1 : 0); }
needDocker();
if (cmd === '--self-test') await selfTest().catch((e) => { console.error(String(e.message ?? e)); process.exitCode = 1; });
if (cmd === 'start') {
  const { url, pwFile } = run({ home, name, port: 8316 + 1, scan: 5 });
  console.log(`Ready in about a minute: ${url}\nName: dip   Password: in ${pwFile}\nPut videos in ${join(home, 'videos')}; new ones appear within 5 minutes.`);
}
if (cmd === 'stop') { try { docker('rm', '-f', name); } catch { /* not running */ } console.log(`Stopped. Your files are still in ${home}`); }
if (cmd === 'status') console.log(docker('ps', '-a', '--filter', 'name=^fireshare$', '--format', '{{.Status}}  {{.Ports}}') || 'Not started.');
