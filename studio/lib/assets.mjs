// Asset registry: scans LUT packs, SFX banks and title packs (e.g. the Drive folder
// "da vinci plugins/DaVinciResolvePlugins" synced by Google Drive for desktop or rclone).
import { readdir, stat, mkdir, readFile, writeFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { loadCube, fingerprint, makeCube } from './cube.mjs';
import { decodePcm } from './audio.mjs';
import { FFMPEG, run, runOk, writeJson, readJson, round, has, filterPath } from './util.mjs';

const hid = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);

async function* walk(dir, depth = 0) {
  if (depth > 8) return;
  let entries; try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === '__MACOSX') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p, depth + 1); else if (e.isFile()) yield p;
  }
}

/** Unzip into cacheDir/<hash>/ (unzip on Linux/macOS, bsdtar on Windows). Refuses entries escaping the target. */
export async function extractZip(zip, cacheDir) {
  const dest = path.join(cacheDir, hid(zip + (await stat(zip)).mtimeMs));
  try { await stat(path.join(dest, '.done')); return dest; } catch { /* extract */ }
  await mkdir(dest, { recursive: true });
  const ok = (await has('unzip', ['-v'])) ? await run('unzip', ['-o', '-qq', zip, '-d', dest]) : await run('tar', ['-xf', zip, '-C', dest]);
  if (ok.code !== 0 && ok.code !== 1) throw new Error(`cannot extract ${path.basename(zip)}: ${ok.stderr.slice(-300)}`);
  const real = await realpath(dest);
  for await (const f of walk(dest)) if (!(await realpath(f)).startsWith(real)) throw new Error(`zip entry escapes target: ${f}`);
  await writeFile(path.join(dest, '.done'), '');
  return dest;
}

// categories shared with the phone (public/cut/sfxroles.js)
export { sfxCategory } from '../public/cut/sfxroles.js';
import { sfxCategory } from '../public/cut/sfxroles.js';
import { analyseFusion, recipeToTitle } from '../public/cut/fusion.js';

/** Peak timing of an SFX: risers peak late (align peak to a cut), hits/whooshes early. */
export async function sfxMeta(file) {
  const pcm = await decodePcm(file, { sr: 8000 });
  const duration = pcm.length / 8000;
  const win = 80; let peak = 0, peakAt = 0; const env = [];
  for (let i = 0; i < pcm.length; i += win) {
    let s = 0; for (let k = i; k < Math.min(pcm.length, i + win); k++) s += Math.abs(pcm[k]);
    const v = s / win; env.push(v); if (v > peak) { peak = v; peakAt = i / 8000; }
  }
  const attack = (env.findIndex((v) => v >= peak * 0.5) * win) / 8000;
  const peaks = []; const step = Math.max(1, Math.floor(env.length / 48));
  for (let i = 0; i < env.length; i += step) peaks.push(round(Math.max(...env.slice(i, i + step)) / (peak || 1), 2));
  return { duration: round(duration), peakAt: round(peakAt), attack: round(Math.max(0, attack)), peaks };
}

/** Fusion .setting macros (inside Plugin Titles.zip): name, fonts, default text. */
export function parseFusionSetting(text, file) {
  const fonts = [...new Set([...text.matchAll(/Font\s*=\s*Input\s*\{\s*Value\s*=\s*"([^"]+)"/g)].map((m) => m[1]))];
  const texts = [...text.matchAll(/StyledText\s*=\s*Input\s*\{\s*Value\s*=\s*"([^"]*)"/g)].map((m) => m[1]).slice(0, 4);
  const name = path.basename(file).replace(/\.setting$/i, '');
  const lower = name.toLowerCase();
  const preset = /lower|third|name/.test(lower) ? 'lower-third' : /credit|imdb|movie|cast/.test(lower) ? 'imdb-credit'
    : /kinetic|pop|word/.test(lower) ? 'kinetic-pop' : /glitch/.test(lower) ? 'glitch' : 'movie-title';
  // the motion itself (slide direction, bars, spread, flip, glitch) for the phone's Pro Titles
  const recipe = analyseFusion(text, file); const t = recipeToTitle(recipe);
  return { name, fonts, texts, preset: recipe.motion.glitch ? 'glitch' : preset, recipe, anim: t.anim, pro: t.pro };
}

export function rtfFonts(rtf) {
  const urls = [...rtf.matchAll(/https?:\/\/[^\s\\}]+/g)].map((m) => m[0]);
  return urls.map((u) => decodeURIComponent((u.match(/specimen\/([^/?#]+)/)?.[1] || u.split('/').pop() || '').replace(/\+/g, ' ').replace(/-/g, ' ')))
    .map((n) => n.replace(/\b\w/g, (c) => c.toUpperCase())).filter(Boolean);
}

/** Built-in looks so the studio works before any Drive sync (match reelgen2 grades). */
export async function ensureBuiltins(dataDir) {
  const dir = path.join(dataDir, 'builtin');
  await mkdir(dir, { recursive: true });
  const looks = {
    'BD316 Red Room': (r, g, b) => [r * 1.12 + 0.03, g * 0.86, b * 0.8],
    'Teal Orange': (r, g, b) => { const l = 0.3 * r + 0.6 * g + 0.1 * b; return [r + 0.12 * l - 0.03, g + 0.02, b + 0.1 * (1 - l) - 0.05]; },
    'Mono Punch': (r, g, b) => { const l = 0.3 * r + 0.6 * g + 0.1 * b; const c = Math.min(1, Math.max(0, (l - 0.5) * 1.4 + 0.5)); return [c, c, c]; },
    'Cyber Magenta': (r, g, b) => [r * 1.1 + 0.05, g * 0.8, b * 1.2 + 0.05],
    'Log To Rec709 (generic)': (r, g, b) => [r, g, b].map((v) => 1 / (1 + Math.exp(-(v - 0.42) * 9))),
  };
  for (const [name, fn] of Object.entries(looks)) {
    const f = path.join(dir, `${name}.cube`);
    try { await stat(f); } catch { await writeFile(f, makeCube(17, fn, name)); }
  }
  const sfx = {
    'Builtin Riser.wav': ['-f', 'lavfi', '-i', 'aevalsrc=0.6*sin(2*PI*(200+900*t*t/4)*t)*(t/2):s=44100:d=2', '-f', 'lavfi', '-i', 'anoisesrc=d=2:c=pink:a=0.25', '-filter_complex', '[1]afade=t=in:d=2[n];[0][n]amix=2:normalize=0'],
    'Builtin Impact Hit.wav': ['-f', 'lavfi', '-i', 'aevalsrc=0.9*sin(2*PI*55*t)*exp(-4*t)+0.4*sin(2*PI*110*t)*exp(-9*t):s=44100:d=1.2'],
    'Builtin Whoosh.wav': ['-f', 'lavfi', '-i', 'anoisesrc=d=0.8:c=white:a=0.5', '-af', 'bandpass=f=1800:w=1200,afade=t=in:d=0.35,afade=t=out:st=0.4:d=0.4'],
    'Builtin Glitch.wav': ['-f', 'lavfi', '-i', "aevalsrc='0.5*sgn(sin(2*PI*90*t))*mod(floor(t*25)\\,2)':s=44100:d=0.5"],
  };
  for (const [name, args] of Object.entries(sfx)) {
    const f = path.join(dir, name);
    try { await stat(f); } catch { await runOk(FFMPEG, ['-v', 'error', '-y', ...args, '-ac', '2', f]); }
  }
  return dir;
}

/**
 * Scan source folders into a registry. Zips are extracted into the cache.
 * dirs: absolute folders (Drive for desktop path, rclone mirror, any local pack folder).
 */
export async function scanAssets(dirs, dataDir, { onProgress } = {}) {
  const cache = path.join(dataDir, 'cache', 'zips');
  const reg = { luts: [], sfx: [], titles: [], fonts: [], projects: [], errors: [], scannedAt: new Date().toISOString(), dirs };
  const builtin = await ensureBuiltins(dataDir);
  const roots = [builtin, ...dirs];
  const files = [];
  // .zip and DaVinci .drfx bundles (also zips) are opened, nested ones too (Plugin Titles.zip -> .drfx -> .setting)
  const take = async (dir, root, from, depth) => {
    for await (const f of walk(dir)) {
      if (/\.(zip|drfx)$/i.test(f) && depth < 3) {
        try { await take(await extractZip(f, cache), root, from || f, depth + 1); } catch (e) { reg.errors.push({ file: f, error: e.message }); }
        if (/\.drfx$/i.test(f)) files.push({ f, root, from });
      } else files.push({ f, root, from });
    }
  };
  for (const root of roots) await take(root, root, undefined, 0);
  let i = 0;
  for (const { f, root, from } of files) {
    i++; if (i % 25 === 0) onProgress?.(i / files.length);
    const rel = path.relative(root, from || f);
    const pack = root === builtin ? 'Built-in' : packName(rel, from, f);
    try {
      if (/\.cube$/i.test(f)) {
        const lut = await loadCube(f);
        reg.luts.push({ id: hid(f), name: cleanName(path.basename(f, path.extname(f)), pack), pack, file: f, size: lut.size, fp: fingerprint(lut), builtin: root === builtin });
      } else if (/\.(wav|mp3|aiff?|flac|ogg)$/i.test(f)) {
        const name = path.basename(f, path.extname(f));
        reg.sfx.push({ id: hid(f), name, pack, category: sfxCategory(`${name} ${rel}`), file: f, ...(await sfxMeta(f)), builtin: root === builtin });
      } else if (/\.setting$/i.test(f)) {
        reg.titles.push({ id: hid(f), file: f, pack, ...parseFusionSetting(await readFile(f, 'utf8'), f) });
      } else if (/\.rtf$/i.test(f) && /font/i.test(f)) {
        reg.fonts.push(...rtfFonts(await readFile(f, 'utf8')));
      } else if (/\.(ttf|otf)$/i.test(f)) {
        reg.fonts.push(path.basename(f, path.extname(f)));
      } else if (/\.(drp|drt|drfx)$/i.test(f)) {
        reg.projects.push({ id: hid(f), name: path.basename(f), file: f, note: /\.drfx$/i.test(f) ? 'DaVinci bundle: its Fusion titles are read into Pro Titles' : 'Resolve archive: open in DaVinci; titles mapped to built-in presets' });
      }
    } catch (e) { reg.errors.push({ file: f, error: e.message }); }
  }
  reg.fonts = [...new Set(reg.fonts)];
  reg.luts.sort((a, b) => (a.pack + a.name).localeCompare(b.pack + b.name, undefined, { numeric: true }));
  await writeJson(path.join(dataDir, 'registry.json'), reg);
  return reg;
}

function packName(rel, from, f) {
  const parts = rel.split(path.sep);
  const pk = parts.find((p) => /LUT|Sound|SFX|Titles|Effects/i.test(p) && !/All LUT Packs|All Sound Effects/i.test(p)) || parts[0];
  return (pk || path.basename(from || f)).replace(/\.zip$/i, '');
}
const cleanName = (n, pack) => n.replace(new RegExp(`^${pack.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '').trim() || n;

export async function loadRegistry(dataDir) {
  return readJson(path.join(dataDir, 'registry.json'), null);
}

/** Before/after thumbnail of a LUT on a reference frame (cached JPEG). */
export async function lutThumb(lut, refImage, dataDir) {
  const out = path.join(dataDir, 'cache', 'thumbs', `${lut.id}-${hid(refImage)}.jpg`);
  try { await stat(out); return out; } catch { /* render */ }
  await mkdir(path.dirname(out), { recursive: true });
  await runOk(FFMPEG, ['-v', 'error', '-y', '-i', refImage, '-vf', `scale=320:-2,lut3d=file='${filterPath(lut.file)}'`, '-frames:v', '1', '-q:v', '4', out]);
  return out;
}

/** Reference chart used for LUT thumbnails when no project frame exists: skin, sky, foliage, grey ramp. */
export async function referenceChart(dataDir) {
  const out = path.join(dataDir, 'builtin', 'reference.png');
  try { await stat(out); return out; } catch { /* make */ }
  await runOk(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i',
    'color=c=0xC89678:s=320x180,drawbox=x=0:y=0:w=106:h=90:c=0x5A8FC8:t=fill,drawbox=x=106:y=0:w=107:h=90:c=0x4F7A3A:t=fill,drawbox=x=213:y=0:w=107:h=90:c=0xB03030:t=fill',
    '-f', 'lavfi', '-i', 'gradients=s=320x60:c0=black:c1=white:x0=0:y0=0:x1=320:y1=0:n=2',
    '-filter_complex', '[0][1]overlay=0:120', '-frames:v', '1', out]);
  return out;
}
