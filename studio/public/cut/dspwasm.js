// Loader for the Rust DSP module (rust/studio-dsp -> public/cut/wasm/studio_dsp.wasm, 34 KB; the build copies it to build/wasm/).
// Plain WebAssembly exports over linear memory: no glue code, no imports. Every caller keeps the
// JavaScript path (dsp.js) as the fallback, so a phone without WebAssembly still works, only slower.
import { features as featuresJs } from './dsp.js';

let mod = null, tried = null;

/** Loads the module once. `src` is the .wasm bytes (Node, tests) or a URL (the app). Resolves to true when ready. */
export function initDspWasm(src) {
  return (tried ||= (async () => {
    try {
      const bytes = src instanceof Uint8Array || src instanceof ArrayBuffer ? src : await (await fetch(src || new URL('./wasm/studio_dsp.wasm', import.meta.url))).arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      mod = instance.exports; return true;
    } catch (e) { console.warn('Rust DSP unavailable, using JavaScript:', e.message); mod = null; return false; }
  })());
}
export const dspWasmReady = () => !!mod;

/** Frame features of a mono 22 050 Hz signal: Rust when loaded, else the JavaScript original. Same output shape. */
export function features(pcm) {
  if (!mod) return featuresJs(pcm);
  const n = pcm.length, frames = mod.dsp_frame_count(n);
  const inP = mod.dsp_alloc(n), outP = mod.dsp_alloc(Math.max(1, 5 * frames));
  try {
    new Float32Array(mod.memory.buffer, inP, n).set(pcm);
    mod.dsp_features(inP, n, outP);
    const all = new Float32Array(mod.memory.buffer, outP, 5 * frames); const part = (i) => all.slice(i * frames, (i + 1) * frames);
    return { flux: part(0), low: part(1), high: part(2), rms: part(3), vocal: part(4), fps: 22050 / 512, engine: 'rust' };
  } finally { mod.dsp_free(inP, n); mod.dsp_free(outP, Math.max(1, 5 * frames)); }
}

/** Test hook: bytes of linear memory in use (constant across calls when nothing leaks). */
export const __memBytes = () => (mod ? mod.memory.buffer.byteLength : 0);
