/* ✨ AI hi-res for the Photo & Video Lab (lab.js): Real-ESRGAN realesr-general-x4v3 (BSD-3, Xintao Wang; ONNX export by
   Qualcomm AI Hub) on onnxruntime-web 1.31.1 (MIT, Microsoft), both self-hosted in /admin/vendor/ort/ (audited in
   SECURITY_AUDIT.md). Runs here, in a module worker, so the page stays responsive; nothing leaves the device.
   The model takes a fixed 128x128 RGB tile (0..1) and returns 512x512. Tiles overlap by 16 px; each tile's outer
   4 input px (16 output px) are dropped where a neighbour exists and the rest of the overlap is cross-faded, so no seams.
   Messages in:  { type: 'run', w, h, data: Uint8ClampedArray RGBA }   (Stop = the page terminates this worker)
   Messages out: { type: 'loading' } · { type: 'progress', done, total, ms } · { type: 'done', w, h, data, ms } ·
                 { type: 'error', message } */
const V = new URL('./vendor/ort/', import.meta.url).href;
// sha256 of the audited files (the wasm after unzipping); a mismatch stops before anything runs
const SHA = {
  wasm: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  onnx: 'ca44c913c9669c5e656d25bc900da6856e828b98422c17f31ddec69d99b331a0',
  data: '512d0ec9940c2e9d85d27f2952f12a0b77b7841dc22df4ce9f3ea458bc98f37f',
};
const T = 128, X = 4, OV = 16, M = 4 * X; // tile, scale, overlap (input px), dropped margin (output px)
let session = null, ort = null;

const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
async function get(name, sum) {
  const r = await fetch(V + name);
  if (!r.ok) throw new Error(`AI file missing (${r.status}): ${name}`);
  let b = new Uint8Array(await r.arrayBuffer());
  if (name.endsWith('.gz') && b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if ((await hex(b)) !== sum) throw new Error(`AI file does not match the audited copy: ${name}`);
  return b;
}
async function init() {
  if (session) return;
  postMessage({ type: 'loading' });
  ort = await import(V + 'ort.wasm.min.mjs');
  const [wasm, model, data] = await Promise.all([get('ort-wasm-simd-threaded.wasm.gz', SHA.wasm), get('real_esrgan_general_x4v3.onnx', SHA.onnx), get('real_esrgan_general_x4v3.data', SHA.data)]);
  Object.assign(ort.env.wasm, { wasmBinary: wasm.buffer, numThreads: 1, proxy: false, wasmPaths: { mjs: V + 'ort-wasm-simd-threaded.mjs' } });
  session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', externalData: [{ path: 'real_esrgan_general_x4v3.data', data }] });
}
// tile starts along one side: 0, 112, 224, … and the last one flush with the edge (sides under 128 px: one padded tile)
function starts(n) {
  if (n <= T) return [0];
  const a = [];
  for (let x = 0; ; x += T - OV) { if (x + T >= n) { a.push(n - T); break; } a.push(x); }
  return a;
}
// weight of the new tile at output coordinate p, when the previous tile ended at prevEnd (output px) and this starts at s
const ramp = (p, s, prevEnd) => (prevEnd <= s ? 1 : Math.min(1, Math.max(0, (p - s - M) / Math.max(1, prevEnd - s - 2 * M))));

async function run({ w, h, data }) {
  const t0 = performance.now();
  await init();
  const W = w * X, H = h * X, out = new Uint8ClampedArray(W * H * 4);
  const xs = starts(w), ys = starts(h), total = xs.length * ys.length, inp = new Float32Array(3 * T * T), plane = T * T, oplane = (T * X) ** 2;
  const iname = session.inputNames[0], oname = session.outputNames[0];
  let done = 0;
  for (let yi = 0; yi < ys.length; yi++) {
    for (let xi = 0; xi < xs.length; xi++) {
      const tx = xs[xi], ty = ys[yi], ts = performance.now();
      for (let y = 0; y < T; y++) { // edge pixels repeat where the photo is smaller than a tile
        const sy = Math.min(h - 1, ty + y);
        for (let x = 0; x < T; x++) {
          const si = (sy * w + Math.min(w - 1, tx + x)) * 4, di = y * T + x;
          inp[di] = data[si] / 255; inp[plane + di] = data[si + 1] / 255; inp[2 * plane + di] = data[si + 2] / 255;
        }
      }
      const res = await session.run({ [iname]: new ort.Tensor('float32', inp, [1, 3, T, T]) });
      const o = res[oname].data, OT = T * X, ox = tx * X, oy = ty * X;
      const pex = xi ? (xs[xi - 1] + T) * X : 0, pey = yi ? (ys[yi - 1] + T) * X : 0;
      for (let y = 0; y < OT && oy + y < H; y++) {
        const wy = ramp(oy + y, oy, pey);
        if (wy <= 0) continue;
        for (let x = 0; x < OT && ox + x < W; x++) {
          const k = wy * ramp(ox + x, ox, pex);
          if (k <= 0) continue;
          const di = ((oy + y) * W + ox + x) * 4, si = y * OT + x;
          const r = o[si] * 255, g = o[oplane + si] * 255, b = o[2 * oplane + si] * 255;
          if (k >= 1) { out[di] = r; out[di + 1] = g; out[di + 2] = b; } else {
            out[di] = out[di] + (r - out[di]) * k; out[di + 1] = out[di + 1] + (g - out[di + 1]) * k; out[di + 2] = out[di + 2] + (b - out[di + 2]) * k;
          }
          out[di + 3] = data[(((oy + y) / X | 0) * w + ((ox + x) / X | 0)) * 4 + 3]; // transparency: from the source pixel
        }
      }
      for (const t of Object.values(res)) t.dispose?.();
      postMessage({ type: 'progress', done: ++done, total, ms: performance.now() - ts });
    }
  }
  postMessage({ type: 'done', w: W, h: H, data: out, ms: performance.now() - t0 }, [out.buffer]);
}
onmessage = (e) => {
  if (e.data?.type !== 'run') return;
  run(e.data).catch((err) => postMessage({ type: 'error', message: String(err?.message || err) }));
};
