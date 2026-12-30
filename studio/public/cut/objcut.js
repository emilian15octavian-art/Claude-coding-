// "Cut out anything" on the phone (v9): U^2-Net small (u2netp, Apache-2.0, 4.4 MB) finds the main
// object in a photo or video frame (a person, a guitar, a product, a logo on a wall), and we turn its
// mask into a transparent PNG at the original resolution. Runs offline with onnxruntime-web (WASM).
// The person-only MediaPipe cut-out stays in ai.js; this one works for any object.

const N = 320, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
let sessionP = null;

/** onnxruntime-web (WASM, single thread) with one model; shared by the cut-out and depth tools. */
export async function ortSession(model) {
  const ort = await import('onnxruntime-web/wasm');
  const base = new URL('build/ort/', document.baseURI).href;
  ort.env.wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm` };
  ort.env.wasm.numThreads = 1;
  return { ort, s: await ort.InferenceSession.create(new URL(`build/models/${model}`, document.baseURI).href, { executionProviders: ['wasm'] }) };
}
async function session() {
  if (!sessionP) sessionP = (async () => {
    const ort = await import('onnxruntime-web/wasm');
    const base = new URL('build/ort/', document.baseURI).href;
    ort.env.wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm` };
    ort.env.wasm.numThreads = 1;
    const s = await ort.InferenceSession.create(new URL('build/models/u2netp.onnx', document.baseURI).href, { executionProviders: ['wasm'] });
    return { ort, s };
  })().catch((e) => { sessionP = null; throw e; });
  return sessionP;
}

/** RGBA pixels (any size) -> normalised 1x3x320x320 float tensor data (bilinear resize). */
export function toInput(rgba, w, h, N = 320) {
  const d = new Float32Array(3 * N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const sx = Math.min(w - 1, ((x + 0.5) * w) / N - 0.5), sy = Math.min(h - 1, ((y + 0.5) * h) / N - 0.5);
    const x0 = Math.max(0, Math.floor(sx)), y0 = Math.max(0, Math.floor(sy)), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = Math.max(0, sx - x0), fy = Math.max(0, sy - y0);
    for (let c = 0; c < 3; c++) {
      const p = (xx, yy) => rgba[(yy * w + xx) * 4 + c];
      const v = (p(x0, y0) * (1 - fx) + p(x1, y0) * fx) * (1 - fy) + (p(x0, y1) * (1 - fx) + p(x1, y1) * fx) * fy;
      d[c * N * N + y * N + x] = (v / 255 - MEAN[c]) / STD[c];
    }
  }
  return d;
}

/** Model mask (320x320, any range) -> alpha 0..255 for a w x h image: min-max normalised, bilinear
 *  up-sampled, with a soft edge (`feather`) so hair and strings don't look cut with scissors. */
export function maskToAlpha(mask, w, h, { feather = 0.12 } = {}) {
  let lo = Infinity, hi = -Infinity; for (const v of mask) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1, a = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(N - 1, Math.max(0, ((x + 0.5) * N) / w - 0.5)), sy = Math.min(N - 1, Math.max(0, ((y + 0.5) * N) / h - 0.5));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    const m = (xx, yy) => (mask[yy * N + xx] - lo) / span;
    const v = (m(x0, y0) * (1 - fx) + m(x1, y0) * fx) * (1 - fy) + (m(x0, y1) * (1 - fx) + m(x1, y1) * fx) * fy;
    a[y * w + x] = Math.round(Math.min(1, Math.max(0, (v - 0.5 + feather) / (2 * feather))) * 255);
  }
  return a;
}

/** Image/video-frame Blob or canvas -> PNG Blob with the background removed. */
export async function cutOutObject(src, { maxSide = 2048, feather } = {}) {
  const bmp = src instanceof HTMLCanvasElement ? src : await createImageBitmap(src);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const { ort, s } = await session();
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', toInput(img.data, c.width, c.height), [1, 3, N, N]) });
  const alpha = maskToAlpha(r[s.outputNames[0]].data, c.width, c.height, { feather });
  for (let i = 0; i < alpha.length; i++) img.data[i * 4 + 3] = alpha[i];
  ctx.putImageData(img, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png'));
}
