// Import asset packs straight from the phone (Drive app, Downloads, USB): .zip / .drfx archives,
// loose .cube / .setting / .wav files. Archives are unpacked in memory with fflate (MIT); nested
// archives (a .drfx inside "Plugin Titles.zip") are opened too. Nothing is executed: .cube is
// parsed as numbers, .setting as text, audio is decoded by the browser.
import { unzipSync, strFromU8 } from 'fflate';
import { analyseFusion } from './fusion.js';
import { sfxCategory } from './sfxroles.js';

const LIMIT = 400 * 1024 * 1024; // refuse archives that would unpack past 400 MB (zip bombs)
const AUDIO = /\.(wav|mp3|m4a|aac|ogg|flac|aiff?)$/i;
const mimeOf = (n) => (/\.mp3$/i.test(n) ? 'audio/mpeg' : /\.m4a$/i.test(n) ? 'audio/mp4' : /\.ogg$/i.test(n) ? 'audio/ogg' : /\.flac$/i.test(n) ? 'audio/flac' : 'audio/wav');
const skip = (n) => /(^|\/)(__MACOSX|\.DS_Store|\._)/.test(n);

/** Pack name from a path inside the archive: the folder that names a pack ("Ultra Cyber LUTs"). */
export function packOf(p, fallback) {
  const parts = p.split('/').slice(0, -1).filter((x) => !/^(All LUT Packs|All Sound Effects|Edit|Titles|Fusion|Templates)/i.test(x));
  return parts.find((x) => /LUT|Sound|SFX|Titles|Effects|Impacts|Robotic|Digital|Drone|Bass|Transition/i.test(x)) || parts.at(-1) || fallback;
}

/** Walk one archive (Uint8Array) -> entries {path, data}. */
function unpack(u8, prefix, budget) {
  const files = unzipSync(u8, { filter: (f) => !skip(f.name) && (budget.left -= f.originalSize) > 0 });
  if (budget.left <= 0) throw new Error('archive too large to open on the phone (over 400 MB unpacked)');
  const out = [];
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('/')) continue;
    const p = `${prefix}${name}`;
    if (/\.(zip|drfx)$/i.test(name)) out.push(...unpack(data, `${p.replace(/\.(zip|drfx)$/i, '')}/`, budget));
    else out.push({ path: p, data });
  }
  return out;
}

/**
 * files: File[] (picked by the user). Returns { luts:[{name, pack, text}], titles:[recipe], sounds:[File & {category, pack}], skipped }.
 */
export async function importPacks(files) {
  const res = { luts: [], titles: [], sounds: [], skipped: 0 };
  const budget = { left: LIMIT };
  for (const f of files) {
    const base = f.name.replace(/\.[^.]+$/, '');
    let entries;
    if (/\.(zip|drfx)$/i.test(f.name)) entries = unpack(new Uint8Array(await f.arrayBuffer()), `${base}/`, budget);
    else entries = [{ path: f.name, data: null, file: f }];
    for (const e of entries) {
      const name = e.path.split('/').pop(); const pack = packOf(e.path, base);
      const text = async () => (e.file ? e.file.text() : strFromU8(e.data));
      if (/\.cube$/i.test(name)) res.luts.push({ name: name.replace(/\.cube$/i, ''), pack, text: await text() });
      else if (/\.setting$/i.test(name)) { try { res.titles.push({ ...analyseFusion(await text(), name), pack }); } catch { res.skipped++; } }
      else if (AUDIO.test(name)) {
        const file = e.file || new File([e.data], name, { type: mimeOf(name) });
        res.sounds.push(Object.assign(file, { category: sfxCategory(`${name} ${pack}`), pack }));
      } else res.skipped++;
    }
  }
  res.titles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return res;
}
