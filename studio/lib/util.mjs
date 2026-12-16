// Shared helpers: process spawning, ids, paths, JSON storage.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.FFPROBE || 'ffprobe';
export const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

export const id = (n = 6) => randomBytes(n).toString('base64url').replace(/[-_]/g, 'x').toLowerCase();

/** Run a command; resolves {code, stdout(Buffer), stderr(string)}. Never uses a shell. */
export function run(cmd, args, { input, onStderr, timeoutMs = 0, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true });
    const out = []; let err = '';
    let timer = timeoutMs ? setTimeout(() => p.kill('SIGKILL'), timeoutMs) : null;
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { const s = d.toString(); err += s; if (err.length > 2e6) err = err.slice(-1e6); onStderr?.(s); });
    p.on('error', (e) => { if (timer) clearTimeout(timer); reject(e); });
    p.on('close', (code) => { if (timer) clearTimeout(timer); resolve({ code, stdout: Buffer.concat(out), stderr: err }); });
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}

export async function runOk(cmd, args, opts) {
  const r = await run(cmd, args, opts);
  if (r.code !== 0) {
    const tail = r.stderr.split('\n').filter(Boolean).slice(-12).join('\n');
    throw new Error(`${path.basename(cmd)} exited ${r.code}: ${tail}`);
  }
  return r;
}

/** True when a binary can be started (used for optional tools). */
export async function has(cmd, args = ['--version']) {
  try { const r = await run(cmd, args, { timeoutMs: 8000 }); return r.code === 0; } catch { return false; }
}

export async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; }
}

/** Atomic JSON write (tmp + rename) so a crash never leaves half a file. */
export async function writeJson(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, file);
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/** Escape a path for use inside an ffmpeg filter argument (lut3d=file=..., subtitles=...). */
export function filterPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/,/g, '\\,').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
}

export const ASPECTS = {
  '9:16': { w: 1080, h: 1920 },
  '16:9': { w: 1920, h: 1080 },
  '1:1': { w: 1080, h: 1080 },
  '4:5': { w: 1080, h: 1350 },
};

/** Named resolutions so prompts can say "4k vertical", "1080p", "720p square". */
export const NAMED_RES = { '4k': '3840x2160', '4k-vertical': '2160x3840', '2k': '2560x1440', '1080p': '1920x1080', '1080p-vertical': '1080x1920', '720p': '1280x720', '720p-vertical': '720x1280', 'square-4k': '2160x2160' };

/** An output is an aspect name (9:16, 16:9, 1:1, 4:5) or any exact size "WxH" (64..8192, made even). */
export function isOutput(o) {
  if (ASPECTS[o]) return true;
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(String(o));
  return !!m && +m[1] >= 64 && +m[2] >= 64 && +m[1] <= 8192 && +m[2] <= 8192;
}

export function aspectSize(aspect, scale = 1) {
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(String(aspect));
  const a = m ? { w: +m[1], h: +m[2] } : ASPECTS[aspect];
  if (!a || (m && !isOutput(aspect))) throw new Error(`unknown output ${aspect}`);
  const even = (v) => Math.max(2, Math.round((v * scale) / 2) * 2);
  return { w: even(a.w), h: even(a.h) };
}
