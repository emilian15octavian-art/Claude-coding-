// "Photo to 3D" (v9): reads the depth of any photo on the phone (MiDaS v2.1 small, MIT, quantised to
// 17 MB) and renders a real 2.5D camera move from it: near things move more than far things, the way
// Higgsfield-style "3D photo" shots look. Everything runs offline; the result is a normal MP4 clip.
import { toInput, ortSession } from './objcut.js';

export const DEPTH_N = 256;
export const DEPTH_MOVES = ['dolly-in', 'dolly-out', 'orbit', 'rise', 'sway', 'vertigo'];
export const DEPTH_MOVE_NAMES = { 'dolly-in': '3D dolly in', 'dolly-out': '3D pull back', orbit: '3D orbit', rise: '3D rise', sway: '3D sway', vertigo: '3D vertigo' };

/** Raw MiDaS output (inverse depth, any range) -> 0..1 (1 = nearest), robust to outliers, lightly blurred. */
export function normalizeDepth(raw, n = DEPTH_N) {
  const s = Float32Array.from(raw).sort(), lo = s[Math.floor(s.length * 0.02)], hi = s[Math.floor(s.length * 0.98)], span = hi - lo || 1;
  const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = Math.min(1, Math.max(0, (raw[i] - lo) / span));
  const b = new Float32Array(n * n); // 3x3 box blur so edges do not tear
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = 0, c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < n && yy < n) { t += a[yy * n + xx]; c++; } } b[y * n + x] = t / c; }
  return b;
}

/** Camera for a move at k in 0..1: zoom (>=1), parallax offset (ox, oy) and focus depth. */
export function parallaxCamera(move, k, amt = 0.035) {
  const e = k * k * (3 - 2 * k), w = Math.sin(k * Math.PI * 2);
  switch (move) {
    case 'dolly-out': return { zoom: 1.16 - 0.1 * e, ox: 0, oy: -amt * 0.4 * (1 - e), focus: 0.35, push: 0.05 * (1 - e) };
    case 'orbit': return { zoom: 1.1, ox: amt * (2 * e - 1), oy: 0, focus: 0.5, push: 0 };
    case 'rise': return { zoom: 1.1, ox: 0, oy: amt * (1 - 2 * e), focus: 0.4, push: 0 };
    case 'sway': return { zoom: 1.1, ox: amt * 0.8 * w, oy: amt * 0.25 * Math.sin(k * Math.PI * 4), focus: 0.5, push: 0 };
    case 'vertigo': return { zoom: 1.06 + 0.1 * e, ox: 0, oy: 0, focus: 0.9, push: -0.06 * e };
    default: return { zoom: 1.06 + 0.1 * e, ox: 0, oy: -amt * 0.3 * e, focus: 0.3, push: 0.05 * e }; // dolly-in
  }
}

/** Largest UV shift any pixel can get for a camera (used to prove the frame edge never shows). */
export const maxShift = (c) => Math.max(Math.abs(c.ox), Math.abs(c.oy)) + Math.abs(c.push) * 0.5;

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D img, dep; uniform float zoom, focus, push, imgA, outA; uniform vec2 off;
vec2 cover(vec2 u){ vec2 c = u - 0.5; if (imgA > outA) c.x *= outA / imgA; else c.y *= imgA / outA; return c + 0.5; }
void main(){
  vec2 base = (uv - 0.5) / zoom + 0.5; vec2 p = base;
  for (int i = 0; i < 8; i++) { float d = texture(dep, cover(p)).r; p = base - off * (d - focus) - (base - 0.5) * push * d; }
  o = vec4(texture(img, clamp(cover(p), 0.0, 1.0)).rgb, 1.0);
}`;

/** WebGL2 renderer for one photo + its depth map. */
export class ParallaxGL {
  constructor(W, H) {
    this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    const gl = this.gl = this.canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false }); if (!gl) throw new Error('WebGL2 is not available');
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = (n) => gl.getUniformLocation(pr, n); gl.viewport(0, 0, W, H); this.W = W; this.H = H;
  }
  tex(unit, setup) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); setup(gl); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  load(image, depth, n = DEPTH_N) {
    const gl = this.gl;
    this.tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image));
    const d8 = new Uint8Array(n * n); for (let i = 0; i < d8.length; i++) d8[i] = Math.round(depth[i] * 255);
    this.tex(1, () => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d8); });
    gl.uniform1i(this.u('img'), 0); gl.uniform1i(this.u('dep'), 1);
    gl.uniform1f(this.u('imgA'), (image.naturalWidth || image.videoWidth || image.width) / (image.naturalHeight || image.videoHeight || image.height)); gl.uniform1f(this.u('outA'), this.W / this.H);
  }
  draw(c) { const gl = this.gl; gl.uniform1f(this.u('zoom'), c.zoom); gl.uniform1f(this.u('focus'), c.focus); gl.uniform1f(this.u('push'), c.push); gl.uniform2f(this.u('off'), c.ox, c.oy); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
}

let sessionP = null;
const depthSession = () => (sessionP ||= ortSession('midas_small_q8.onnx').catch((e) => { sessionP = null; throw e; }));

/** Depth map (0..1, 1 = near) for any image/canvas/bitmap. */
export async function estimateDepth(image) {
  const w = image.naturalWidth || image.videoWidth || image.width, h = image.naturalHeight || image.videoHeight || image.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0);
  const { ort, s } = await depthSession();
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', toInput(x.getImageData(0, 0, w, h).data, w, h, DEPTH_N), [1, 3, DEPTH_N, DEPTH_N]) });
  return normalizeDepth(r[s.outputNames[0]].data);
}

/** Render a photo as a 3D camera-move MP4 (Blob). */
export async function photoTo3D(image, { move = 'dolly-in', W = 1080, H = 1920, dur = 4, fps = 30, depth = null, onProgress = () => {} } = {}) {
  W -= W % 2; H -= H % 2; const d = depth || await estimateDepth(image); onProgress(0.15);
  const R = new ParallaxGL(W, H); R.load(image, d);
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, getFirstEncodableVideoCodec, QUALITY_HIGH } = await import('mediabunny');
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: W, height: H }); if (!codec) throw new Error('This phone cannot encode video');
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const src = new CanvasSource(R.canvas, { codec, quality: QUALITY_HIGH, keyFrameInterval: 1 }); out.addVideoTrack(src, { frameRate: fps }); await out.start();
  const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) { R.draw(parallaxCamera(move, i / (n - 1))); await src.add(i / fps, 1 / fps); if (i % 10 === 0) onProgress(0.15 + 0.8 * (i / n)); }
  src.close(); await out.finalize(); onProgress(1);
  return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), depth: d };
}
