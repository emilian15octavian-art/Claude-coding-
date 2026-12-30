// Dip's DaVinci Resolve packs, inside the app (v7). The build puts one compressed file next to the
// editor (build/packs/bd316-packs.zip, never in Git: the packs are purchased). Inside it:
//  - luts.bin.gz: every 3D LUT from "All LUT Packs in one Download" resampled to 17³ (33³ for the
//    LUTs that had 33+ points), 8-bit, delta-coded per channel and gzipped: 2054 LUTs in 7.5 MB
//    (461 MB of .cube text on Drive). Layout: u32 json length, json index [{n,p,s,z,o}], then for each
//    LUT the planes R,G,B of z³ bytes, each the 3-D difference of the [b][g][r] grid.
//  - sfx/NNNN.ogg: every sound from "All Sound Effects In One Download" (+ swipe/overlay sounds)
//    as mono Opus 32 kb/s, at most 15 s: 1739 sounds in 49 MB (8 GB of WAV on Drive).
//  - index.json: { sounds: [{n name, p pack, f file, src folder}] }.
// The zip is stored (not deflated), so a sound is a byte range of it: nothing is unpacked up front.
import { gunzipSync, strFromU8 } from 'fflate';

export const DV_URL = 'build/packs/bd316-packs.zip';
let zip = null; let dir = null; let lutRaw = null; let lutIdx = null; let lutBase = 0; let index = null;

async function openZip(url = DV_URL) {
  if (dir) return dir;
  const r = await fetch(url); if (!r.ok) throw new Error('the DaVinci packs are not in this build');
  zip = await r.blob();
  const tailLen = Math.min(zip.size, 66000);
  const tail = new DataView(await zip.slice(zip.size - tailLen).arrayBuffer());
  let e = -1; for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('packs file is damaged');
  const cdSize = tail.getUint32(e + 12, true), cdOff = tail.getUint32(e + 16, true);
  const cd = new DataView(await zip.slice(cdOff, cdOff + cdSize).arrayBuffer()); const td = new TextDecoder();
  dir = new Map();
  for (let p = 0; p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50;) {
    const method = cd.getUint16(p + 10, true), size = cd.getUint32(p + 20, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true), off = cd.getUint32(p + 42, true);
    const name = td.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    dir.set(name, { method, size, off }); p += 46 + nl + xl + cl;
  }
  return dir;
}
/** The bytes of one stored entry, as a Blob (a slice of the zip: no copy). */
async function entry(name) {
  const d = (await openZip()).get(name); if (!d) throw new Error(`${name} missing from the packs`);
  if (d.method !== 0) throw new Error('packs entry is compressed (expected stored)');
  const h = new DataView(await zip.slice(d.off, d.off + 30).arrayBuffer());
  const start = d.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  return zip.slice(start, start + d.size);
}
export async function dvAvailable() { try { await openZip(); return true; } catch { return false; } }

/** Load the LUT index (and keep the decoded table in memory, ~42 MB). */
export async function dvLuts() {
  if (lutIdx) return lutIdx;
  lutRaw = gunzipSync(new Uint8Array(await (await entry('luts.bin.gz')).arrayBuffer()));
  const jl = new DataView(lutRaw.buffer, lutRaw.byteOffset, 4).getUint32(0, true);
  lutIdx = JSON.parse(strFromU8(lutRaw.subarray(4, 4 + jl))); lutBase = 4 + jl;
  return lutIdx;
}
/** RGBA LUT for the compositor ({size, data}), decoded from the delta-coded table. */
export function decodeLut(raw, base, x) {
  const z = x.z, n = z * z * z, zz = z * z; const out = new Uint8Array(n * 4); const v = new Uint8Array(n);
  for (let c = 0; c < 3; c++) {
    v.set(raw.subarray(base + x.o + c * n, base + x.o + (c + 1) * n));
    for (let i = zz; i < n; i++) v[i] += v[i - zz]; // undo along b
    for (let b = 0; b < z; b++) for (let g = 1; g < z; g++) { const o = b * zz + g * z; for (let r = 0; r < z; r++) v[o + r] += v[o - z + r]; } // along g
    for (let row = 0; row < zz; row++) { const o = row * z; for (let r = 1; r < z; r++) v[o + r] += v[o + r - 1]; } // along r
    for (let i = 0; i < n; i++) out[i * 4 + c] = v[i];
  }
  for (let i = 0; i < n; i++) out[i * 4 + 3] = 255;
  return { size: z, data: out };
}
export async function dvLutData(i) { await dvLuts(); return decodeLut(lutRaw, lutBase, lutIdx[i]); }
export function dvLutDataSync(i) { return lutIdx ? decodeLut(lutRaw, lutBase, lutIdx[i]) : null; }

export async function dvSounds() {
  if (index) return index.sounds;
  index = JSON.parse(await (await entry('index.json')).text()); return index.sounds;
}
export async function dvSoundFile(s) { const nm = (s.n || s.name || String(s.f || 'sound').split('/').pop().replace(/\.[^.]+$/, '')).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sound'; return new File([await entry(s.f)], `${nm}.ogg`, { type: 'audio/ogg' }); }
