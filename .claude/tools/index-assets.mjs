#!/usr/bin/env node
// 🧠 Asset brain indexer (CF-1, plan docs/plans/content-factory.md): lists the band's REAL content assets in
// data/soundbank-manifest.json, which worker/assetbrain.js imports (the worker cannot read the repo at runtime).
// Only what exists is indexed: release tracks (src/content/releases), lyric lines from the band's own sheets
// (content-lyrics/*.txt) with timings from content-lyrics/hooks.json and content-lyrics/timing/, reels that really exist
// in public/reels, official videos (src/content/videos), Palace scene art when public/scenes/ has files.
// Nothing is invented: a song without stems is listed under `missing` (a task for the band's PC), energy labels are
// derived from the lyric sheet's own section headers (CHORUS = high-drop, VERSE = groove, BRIDGE = ambient) and say so.
// The output has no build date, so running it twice gives the same file (the worker check compares it with the repo).
// Usage: node .claude/tools/index-assets.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');
export const MANIFEST = 'data/soundbank-manifest.json';

// the band's own one-line meanings (sheet headers) decide the theme; the reasons stay in the manifest
const SONG_THEME = { 'killer-maze': 'doubt', cornucopium: 'doubt', 'gray-gatz-be': 'grace', 'insurrexion-mania': 'faith' };
// reel themes (src/lib/reels.json) → factory themes: the comic, the arcade and the band reels are the DIY story
const REEL_THEME = { faith: 'faith', whyfaith: 'faith', band: 'romania-diy', community: 'romania-diy', feature: 'romania-diy', comic: 'romania-diy', whygames: 'romania-diy', whylabel: 'romania-diy', whyjob: 'after-day-jobs', whyslow: 'after-day-jobs', whyfree: 'after-day-jobs', whypost: 'after-day-jobs', whyshare: 'after-day-jobs' };
const SECTION_ENERGY = { chorus: 'high-drop', verse: 'groove', bridge: 'ambient', intro: 'ambient' };
export const THEMES = ['faith', 'doubt', 'grace', 'after-day-jobs', 'romania-diy'];
export const ENERGIES = ['high-drop', 'groove', 'ambient', 'scream'];

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').replace(/z/g, 's');
const wnorm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9']+/g, '');
const readJson = (root, f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const exists = (root, f) => fs.existsSync(path.join(root, f));
const list = (root, dir, rx) => (exists(root, dir) ? fs.readdirSync(path.join(root, dir)).filter((f) => rx.test(f)).sort() : []);
const pick = (v) => (v && typeof v === 'object' ? v.en ?? Object.values(v)[0] : v) ?? '';
const secs = (iso) => { const m = String(iso || '').match(/PT(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 60 + (+m[2] || 0) : null; };
const round = (n) => Math.round(n * 100) / 100;

// sheet → [{ section, line }] plus the band's meaning line
const parseSheet = (txt) => {
  let section = 'verse'; const lines = []; let meaning = '';
  for (const raw of txt.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith('#')) {
      const h = l.replace(/^#\s*/, '');
      if (/^meaning \(band\):/i.test(h)) meaning = h.replace(/^meaning \(band\):\s*/i, '');
      const s = h.toLowerCase().match(/^(chorus|verse|bridge|intro)\b/);
      if (s) section = s[1];
      continue;
    }
    lines.push({ section, line: l });
  }
  return { lines, meaning };
};

// sequential word match: each sheet line is found in the timed words after the previous match (repeats land later)
const timeLines = (lines, words) => {
  const ws = words.map((w) => ({ ...w, n: wnorm(w.word) }));
  let at = 0;
  return lines.map(({ line }) => {
    const want = line.split(/\s+/).map(wnorm).filter(Boolean);
    if (!want.length) return null;
    for (let i = at; i < ws.length; i++) {
      if (ws[i].n !== want[0]) continue;
      const span = want.slice(1, 3).every((w, k) => ws[i + 1 + k]?.n === w);
      if (!span) continue;
      at = i + want.length;
      return round(ws[i].start);
    }
    return null;
  });
};

export const buildManifest = (root = ROOT) => {
  const assets = []; const missing = [];
  const hooks = exists(root, 'content-lyrics/hooks.json') ? readJson(root, 'content-lyrics/hooks.json') : {};
  const releases = list(root, 'src/content/releases', /\.json$/).map((f) => ({ id: f.replace(/\.json$/, ''), ...readJson(root, `src/content/releases/${f}`) }));
  const bySlug = (s) => releases.find((r) => norm(r.id) === norm(s) || norm(r.title) === norm(s));
  const sheets = {};
  for (const r of releases) {
    const sheetPath = `content-lyrics/${r.id}.txt`;
    const sheet = exists(root, sheetPath) ? parseSheet(fs.readFileSync(path.join(root, sheetPath), 'utf8')) : { lines: [], meaning: '' };
    sheets[r.id] = sheet;
    const hook = hooks[r.id];
    const hookSection = hook ? sheet.lines.find((x) => wnorm(x.line) === wnorm(hook.lines?.[0]))?.section : null;
    assets.push({
      id: `track:${r.id}`, kind: 'track', song: r.id, title: r.title, genre: r.genre || '', theme: SONG_THEME[r.id] ?? 'faith',
      energy: SECTION_ENERGY[hookSection] ?? 'groove', energyFrom: hookSection ? `hook section "${hookSection}" in the lyric sheet` : 'default (no timed hook yet)',
      bestFormat: 'reel', url: r.links?.soundcloud || r.soundcloudEmbed || null, page: `/en/music/${r.id}/`, seconds: secs(r.tracks?.[0]?.duration),
      hook: hook ? { at: hook.at, dur: hook.dur, loopAt: hook.loopAt, loopDur: hook.loopDur, master: hook.audio, drive: hook.driveId ?? null } : null,
      hashtags: (r.hashtags ?? []).filter((h) => /^#\w+$/.test(h)).slice(0, 7), meaning: sheet.meaning, sheet: exists(root, sheetPath) ? sheetPath : null,
      stems: 'missing',
    });
    missing.push({ song: r.id, what: 'stems (vocals, drums, bass, guitars) and drop markers', task: 'separate the master on the band PC (StemForge / stemdeck pattern), then re-run this indexer' });
    if (!sheet.lines.length) { missing.push({ song: r.id, what: 'lyric sheet', task: `add ${sheetPath} from the band's own sheet` }); continue; }
    // timings: the song's hook words first (exact), then the whole-song alignment file when there is one
    const timingFile = list(root, 'content-lyrics/timing', new RegExp(`^${r.id}(-[a-z]+)?\\.words\\.json$`))[0];
    const timed = timingFile ? timeLines(sheet.lines, readJson(root, `content-lyrics/timing/${timingFile}`)) : sheet.lines.map(() => null);
    const hookTimes = hook?.words ? timeLines(sheet.lines, hook.words) : sheet.lines.map(() => null);
    const seen = new Set();
    sheet.lines.forEach(({ section, line }, i) => {
      const key = wnorm(line);
      if (seen.has(key)) return; // a repeated chorus line is one asset (its first timing)
      seen.add(key);
      const inHook = (hook?.lines ?? []).some((h) => wnorm(h) === key);
      const at = (inHook ? hookTimes[i] : null) ?? timed[i];
      assets.push({
        id: `lyric:${r.id}:${String(i + 1).padStart(2, '0')}`, kind: 'lyric', song: r.id, title: r.title, line, section,
        theme: SONG_THEME[r.id] ?? 'faith', energy: SECTION_ENERGY[section] ?? 'groove', energyFrom: `section "${section}" in the lyric sheet`,
        bestFormat: at != null ? 'reel' : 'carousel', at: at ?? null, timedBy: at == null ? null : inHook && hookTimes[i] != null ? 'content-lyrics/hooks.json' : `content-lyrics/timing/${timingFile}`,
        hook: inHook, source: sheetPath,
      });
    });
  }
  // reels that really exist on the site
  const reels = exists(root, 'src/lib/reels.json') ? readJson(root, 'src/lib/reels.json') : [];
  const files = new Set(list(root, 'public/reels', /\.mp4$/));
  for (const rl of reels) {
    const file = String(rl.url || '').replace(/^\/reels\//, '');
    if (!files.has(file)) { missing.push({ clip: rl.id, what: `public${rl.url}`, task: 'render the reel again (scripts/tools/make-reels.mjs) or drop it from src/lib/reels.json' }); continue; }
    files.delete(file);
    const songSlug = /^song:/.test(rl.sound || '') ? bySlug(rl.sound.slice(5))?.id ?? null : rl.song ? bySlug(rl.song)?.id ?? null : null;
    const songTrack = songSlug ? assets.find((a) => a.id === `track:${songSlug}`) : null;
    assets.push({
      id: `clip:${rl.id}`, kind: 'clip', path: rl.url, poster: exists(root, `public/reels/${rl.id}.jpg`) ? `/reels/${rl.id}.jpg` : (rl.from ?? [])[0] ?? null,
      song: songSlug, title: songTrack?.title ?? null, seconds: rl.seconds ?? null, sound: rl.sound ?? null, says: rl.says ?? '',
      theme: rl.theme === 'song' && songSlug ? SONG_THEME[songSlug] ?? 'faith' : REEL_THEME[rl.theme] ?? 'romania-diy', reelTheme: rl.theme,
      energy: songTrack?.energy ?? 'groove', energyFrom: songTrack ? `the sound is ${songTrack.title} (${songTrack.energyFrom})` : 'default (no song sound recorded)',
      bestFormat: 'reel', at: typeof rl.source?.start === 'number' ? rl.source.start : null, timedBy: typeof rl.source?.start === 'number' ? 'clip start in the official video' : null,
    });
  }
  for (const file of files) assets.push({ id: `clip:${file.replace(/\.mp4$/, '')}`, kind: 'clip', path: `/reels/${file}`, poster: null, song: null, title: null, seconds: null, sound: null, says: '', theme: 'romania-diy', reelTheme: null, energy: 'groove', energyFrom: 'default (not in src/lib/reels.json)', bestFormat: 'reel', at: null, timedBy: null });
  // official videos (YouTube)
  for (const f of list(root, 'src/content/videos', /\.json$/)) {
    const v = readJson(root, `src/content/videos/${f}`);
    if (!v.youtubeId) continue;
    const s = bySlug(v.song)?.id ?? null;
    assets.push({ id: `video:${f.replace(/\.json$/, '')}`, kind: 'video', song: s, title: v.title, url: `https://www.youtube.com/watch?v=${v.youtubeId}`, date: v.date ?? null, theme: s ? SONG_THEME[s] ?? 'faith' : 'romania-diy', energy: s ? assets.find((a) => a.id === `track:${s}`)?.energy ?? 'groove' : 'groove', energyFrom: 'the song\'s hook section', bestFormat: 'youtube', description: pick(v.description).slice(0, 200) });
  }
  // Palace scene art (procedural by default; only real files are listed)
  for (const zone of list(root, 'public/scenes', /^[a-z0-9-]+$/)) for (const f of list(root, `public/scenes/${zone}`, /\.(webp|jpg|png)$/)) assets.push({ id: `scene:${zone}:${f.replace(/\.\w+$/, '')}`, kind: 'scene', path: `/scenes/${zone}/${f}`, theme: 'romania-diy', energy: 'ambient', energyFrom: 'still image', bestFormat: 'carousel' });
  const count = (k) => assets.filter((a) => a.kind === k).length;
  return {
    _note: 'Generated by .claude/tools/index-assets.mjs from files in this repo. Real assets only; energy labels come from the lyric sheets\' section headers, never from invented analysis. Re-run after adding songs, reels or stems.',
    themes: THEMES, energies: ENERGIES,
    counts: { track: count('track'), lyric: count('lyric'), clip: count('clip'), video: count('video'), scene: count('scene'), stem: 0 },
    assets, missing,
  };
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const out = `${JSON.stringify(buildManifest(), null, 1)}\n`;
  const file = path.join(ROOT, MANIFEST);
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === out;
    console.log(same ? 'soundbank manifest is up to date' : `soundbank manifest is stale: run node .claude/tools/index-assets.mjs`);
    process.exit(same ? 0 : 1);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  const m = JSON.parse(out);
  console.log(`${MANIFEST}: ${Object.entries(m.counts).map(([k, v]) => `${v} ${k}`).join(', ')}; ${m.missing.length} missing item(s) recorded`);
}
