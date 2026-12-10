// Builds the admin Sound bank: CC0 sound effects for music edits (whoosh, riser, impact, drop, glitch …), found with
// the Openverse API (https://api.openverse.org/v1/audio/, license=cc0) and downloaded from Freesound's CDN, then
// trimmed to ≤ 3 s, mono, loudness-normalised (EBU R128, -16 LUFS) with ffmpeg, so every bank sound is small and
// sits evenly under a song. CC0 needs no credit; we keep title, author and source page anyway (banks/sfx.json).
// usage: NODE_USE_ENV_PROXY=1 node scripts/tools/build-sfx-bank.mjs   (needs network to api.openverse.org + cdn.freesound.org, and ffmpeg)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const OUT = path.resolve('public/admin/banks/sfx');
const CATS = [
  ['whoosh', 'Whoosh', 'whoosh swoosh'], ['riser', 'Riser', 'riser build up'], ['impact', 'Impact', 'cinematic impact hit'],
  ['boom', 'Boom', 'boom bass hit'], ['subdrop', 'Sub drop', 'sub drop bass'], ['reverse', 'Reverse cymbal', 'reverse cymbal'],
  ['glitch', 'Glitch', 'glitch digital'], ['scratch', 'Vinyl scratch', 'vinyl scratch'], ['tapestop', 'Tape stop', 'tape stop'],
  ['crowd', 'Crowd cheer', 'crowd cheer concert'], ['shutter', 'Camera shutter', 'camera shutter'], ['heartbeat', 'Heartbeat', 'heartbeat'],
  ['thunder', 'Thunder', 'thunder'], ['feedback', 'Guitar feedback', 'guitar feedback'], ['click', 'Click / pop', 'click pop ui'],
  ['flash', 'Flash / zap', 'zap electric'],
];
const GROUP = { whoosh: 'Transitions & whooshes', reverse: 'Transitions & whooshes', tapestop: 'Transitions & whooshes', impact: 'Sub-drops & impacts', boom: 'Sub-drops & impacts', subdrop: 'Sub-drops & impacts', thunder: 'Sub-drops & impacts', heartbeat: 'Sub-drops & impacts', scratch: 'Studio & vinyl texture', feedback: 'Studio & vinyl texture', click: 'Studio & vinyl texture', shutter: 'Studio & vinyl texture', crowd: 'Studio & vinyl texture', glitch: 'Glitch & riser FX', riser: 'Glitch & riser FX', flash: 'Glitch & riser FX' };
const PER = 2, MIN_MS = 250, MAX_MS = 12000;
fs.mkdirSync(OUT, { recursive: true });
const JSON_PATH = path.join(OUT, '..', 'sfx.json');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// re-runs keep what is already there (anonymous Openverse use is rate-limited: 429 → wait and retry)
const bank = fs.existsSync(JSON_PATH) ? JSON.parse(fs.readFileSync(JSON_PATH, 'utf8')).items.filter((b) => fs.existsSync(path.join(OUT, `${b.id}.mp3`))) : [];
async function search(u) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(u, { headers: { 'User-Agent': 'bd316-sfx-bank/1.0' } });
    if (res.status !== 429) return res;
    await sleep(Math.min(120, Number(res.headers.get('retry-after')) || 30 * (i + 1)) * 1000);
  }
  return { ok: false, status: 429 };
}
for (const [slug, label, q] of CATS) {
  if (bank.filter((b) => b.cat === slug).length >= PER) { console.log(`${slug}: kept`); continue; }
  for (const b of bank.filter((x) => x.cat === slug)) { fs.rmSync(path.join(OUT, `${b.id}.mp3`), { force: true }); }
  bank.splice(0, bank.length, ...bank.filter((x) => x.cat !== slug));
  await sleep(5000);
  const u = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0&source=freesound&page_size=20`;
  const res = await search(u);
  if (!res.ok) { console.error(`✖ ${slug}: Openverse ${res.status}`); continue; }
  const hits = ((await res.json()).results || []).filter((r) => r.license === 'cc0' && /^https:\/\/cdn\.freesound\.org\//.test(r.url) && r.duration >= MIN_MS && r.duration <= MAX_MS && !r.mature);
  let n = 0;
  for (const r of hits) {
    if (n >= PER) break;
    if (bank.some((b) => b.page === r.foreign_landing_url)) continue; // same sound under two names
    const tmp = path.join(os.tmpdir(), `sfx-${r.id}.mp3`);
    const a = await fetch(r.url); if (!a.ok) continue;
    fs.writeFileSync(tmp, Buffer.from(await a.arrayBuffer()));
    const id = `${slug}-${n + 1}`, file = path.join(OUT, `${id}.mp3`);
    const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-t', '3', '-ac', '1', '-ar', '44100', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=out:st=2.85:d=0.15', '-b:a', '96k', file]);
    fs.rmSync(tmp, { force: true });
    if (ff.status !== 0 || !fs.existsSync(file)) continue;
    const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
    bank.push({ id, cat: slug, group: GROUP[slug], label, title: r.title.slice(0, 80), creator: r.creator || '', license: 'CC0 1.0', page: r.foreign_landing_url, src: `/admin/banks/sfx/${id}.mp3`, dur: Math.round(parseFloat(pr.stdout) * 100) / 100, bytes: fs.statSync(file).size });
    n++;
  }
  console.log(`${slug}: ${n}/${PER}`);
}
bank.sort((a, b) => CATS.findIndex((c) => c[0] === a.cat) - CATS.findIndex((c) => c[0] === b.cat) || a.id.localeCompare(b.id));
fs.writeFileSync(JSON_PATH, JSON.stringify({ source: 'Openverse (Freesound), CC0 1.0 only', groups: [...new Set(Object.values(GROUP))], built: new Date().toISOString().slice(0, 10), items: bank }, null, 1) + '\n');
console.log(`${bank.length} sounds, ${(bank.reduce((s, b) => s + b.bytes, 0) / 1048576).toFixed(2)} MB`);
