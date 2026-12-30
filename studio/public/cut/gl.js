import { builtinLut } from './filters.js';
// GPU compositor (WebGL2). One "clip" shader draws any frame source (video element, decoded
// VideoFrame/canvas, photo) with fit, transform, colour adjustments, a 3D LUT and effects into an
// offscreen texture; gl-transitions (482 MIT shaders) mix two of those; the result lands on the canvas.
// The same code renders the live preview and every exported frame, so export == preview.

const VS3 = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const CLIP_FS = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o;
uniform sampler2D tex; uniform sampler3D lut;
uniform float srcA, dstA, fitMode, scale, rot, flipX, lutAmt, lutOn, time;
uniform vec2 off;
uniform float bright, contrast, satur, exposure, temp, tint, vignette, grain, fade, highlights, shadows, sharpen;
uniform float rgb, glitch, vhs, zoomBlur, bw, invert, mirror, glow, pixel, poster, bgMode, opacity;
uniform float hue, split, kaleido, blurA, scan, leak, bars, duo;
uniform vec4 flash; uniform vec3 bgColor;
uniform float keyOn, keySim, keySmooth, keySpill; uniform vec3 keyColor;
uniform vec3 lift, gammaW, gain; uniform float curveOn; uniform vec4 curve[17]; // v9 colour wheels + RGB curves (x master, y r, z g, w b)
float crv(float v, int ch){ float x = clamp(v, 0.0, 1.0) * 16.0; int i = int(min(floor(x), 15.0)); float f = x - float(i); vec4 a = curve[i], b = curve[i + 1]; float lo = ch == 0 ? a.x : ch == 1 ? a.y : ch == 2 ? a.z : a.w; float hi = ch == 0 ? b.x : ch == 1 ? b.y : ch == 2 ? b.z : b.w; return mix(lo, hi, f); }
float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
vec2 srcUv(vec2 q, float k){ return vec2(q.x / (k * srcA) + 0.5, 0.5 - q.y / k); }
vec3 samp(vec2 u){ return texture(tex, u).rgb; }
vec3 hueRot(vec3 c, float a){ const mat3 toY = mat3(0.299,0.596,0.211, 0.587,-0.274,-0.523, 0.114,-0.322,0.312); const mat3 toR = mat3(1.0,1.0,1.0, 0.956,-0.272,-1.106, 0.621,-0.647,1.703); vec3 y = toY * c; float h = atan(y.z, y.y) + a, ch = length(y.yz); return toR * vec3(y.x, ch * cos(h), ch * sin(h)); }
void main(){
  vec2 uv0 = uv; vec2 uv = split > 1.5 ? fract(uv0 * split) : uv0;
  vec2 q = vec2((uv.x - 0.5) * dstA, uv.y - 0.5);
  if (kaleido > 0.5) { float seg = 6.2831853 / max(2.0, kaleido * 2.0); float r = length(q), a = mod(atan(q.y, q.x) + time * 0.3, seg); a = abs(a - seg * 0.5); q = vec2(cos(a), sin(a)) * r; }
  if (mirror > 0.5 && q.x > 0.0) q.x = -q.x;
  q -= vec2(off.x * dstA, -off.y);
  float c = cos(-rot), s = sin(-rot); q = vec2(c*q.x - s*q.y, s*q.x + c*q.y);
  q /= max(scale, 0.001);
  if (flipX > 0.5) q.x = -q.x;
  float kCover = max(1.0, dstA / srcA), kContain = min(1.0, dstA / srcA);
  float k = fitMode < 0.5 ? kCover : kContain;
  vec2 u = srcUv(q, k);
  if (pixel > 0.0) { float n = mix(400.0, 24.0, pixel); u = (floor(u * n) + 0.5) / n; }
  if (glitch > 0.0) {
    float band = floor(u.y * 24.0), tt = floor(time * 14.0);
    float r = rnd(vec2(band, tt));
    if (r > 1.0 - glitch * 0.6) u.x += (rnd(vec2(tt, band)) - 0.5) * 0.25 * glitch;
  }
  if (vhs > 0.0) u.x += sin(u.y * 180.0 + time * 9.0) * 0.0025 * vhs + (rnd(vec2(floor(u.y * 300.0), floor(time * 30.0))) - 0.5) * 0.004 * vhs;
  bool inside = u.x >= 0.0 && u.x <= 1.0 && u.y >= 0.0 && u.y <= 1.0;
  vec3 col; float ka = 1.0;
  if (!inside) {
    if (bgMode < 0.5) col = bgColor;
    else { vec2 ub = srcUv(vec2((uv.x - 0.5) * dstA, uv.y - 0.5), kCover); col = texture(tex, clamp(ub, 0.0, 1.0), 6.0).rgb * 0.7; }
  } else {
    float sp = rgb * 0.012 + vhs * 0.004;
    if (sp > 0.0) col = vec3(samp(u + vec2(sp, 0.0)).r, samp(u).g, samp(u - vec2(sp, 0.0)).b); else col = samp(u);
    if (keyOn > 0.5) { // chroma key in YCbCr: distance of chroma from the key colour
      vec2 cc = vec2(dot(col, vec3(-0.1687, -0.3313, 0.5)), dot(col, vec3(0.5, -0.4187, -0.0813)));
      vec2 kc = vec2(dot(keyColor, vec3(-0.1687, -0.3313, 0.5)), dot(keyColor, vec3(0.5, -0.4187, -0.0813)));
      float d = distance(cc, kc); ka = smoothstep(keySim * 0.4, keySim * 0.4 + keySmooth * 0.25 + 0.001, d);
      float sp2 = clamp(1.0 - d / max(0.001, keySim * 0.4 + 0.12), 0.0, 1.0) * keySpill; float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, vec3(lum), sp2);
    }
    if (zoomBlur > 0.0) { vec3 acc = col; for (int i = 1; i < 10; i++) { float f = 1.0 - float(i) * 0.012 * zoomBlur; acc += samp((u - 0.5) * f + 0.5); } col = acc / 10.0; }
    if (blurA > 0.0) col = mix(col, texture(tex, u, 1.0 + blurA * 5.0).rgb, clamp(blurA * 1.5, 0.0, 1.0));
    if (glow > 0.0) { vec3 b = texture(tex, u, 4.0).rgb; col += max(b - 0.45, 0.0) * glow * 1.6; }
    if (sharpen > 0.0) { vec2 px = vec2(1.0) / vec2(textureSize(tex, 0)); vec3 n = samp(u + vec2(px.x,0.0)) + samp(u - vec2(px.x,0.0)) + samp(u + vec2(0.0,px.y)) + samp(u - vec2(0.0,px.y)); col += (col * 4.0 - n) * sharpen * 0.5; }
  }
  col *= exp2(exposure);
  col += bright * 0.25;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * (1.0 + highlights * 0.5), smoothstep(0.5, 1.0, l));
  col = mix(col, col + shadows * 0.25, 1.0 - smoothstep(0.0, 0.5, l));
  col = (col - 0.5) * (1.0 + contrast) + 0.5;
  l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, 1.0 + satur);
  col += vec3(temp * 0.08, tint * 0.06, -temp * 0.08);
  col = clamp(col, 0.0, 1.0);
  // lift / gamma / gain (Resolve primaries): lift moves the blacks, gain the whites, gamma the mids, per channel
  col = clamp(col * (1.0 + gain) + lift * (1.0 - col), 0.0, 1.0);
  col = pow(col, 1.0 / max(vec3(0.05), 1.0 + gammaW));
  if (curveOn > 0.5) col = clamp(vec3(crv(crv(col.r, 1), 0), crv(crv(col.g, 2), 0), crv(crv(col.b, 3), 0)), 0.0, 1.0);
  if (lutOn > 0.5) { float n = float(textureSize(lut, 0).x); vec3 g = texture(lut, col * ((n - 1.0) / n) + 0.5 / n).rgb; col = mix(col, g, lutAmt); }
  if (poster > 0.0) { float pl = dot(col, vec3(0.2126, 0.7152, 0.0722)); vec3 pc = floor(col * 4.0 + 0.5) / 4.0; float th = smoothstep(0.32, 0.42, pl); vec3 sol = mix(pc * vec3(0.35, 0.1, 0.55), mix(pc, vec3(1.0, 0.92, 0.75), 0.35) * 1.25, th); col = mix(col, sol, poster); }
  if (hue != 0.0) col = clamp(hueRot(col, hue * 6.2831853), 0.0, 1.0);
  if (duo > 0.0) { float dl = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, mix(vec3(0.05, 0.0, 0.02), vec3(0.95, 0.2, 0.22), smoothstep(0.1, 0.9, dl)), duo); }
  if (bw > 0.0) { float m = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, vec3(m), bw); }
  if (invert > 0.0) col = mix(col, 1.0 - col, invert);
  col = mix(col, vec3(0.5), fade * 0.35);
  if (vhs > 0.0) col *= 0.92 + 0.08 * sin(uv.y * 900.0);
  if (scan > 0.0) { col *= 1.0 - scan * 0.35 * (0.5 + 0.5 * sin(uv0.y * 1400.0)); col *= vec3(1.0 + scan * 0.06, 1.0, 1.0 - scan * 0.04); float cd = distance(uv0, vec2(0.5)); col *= 1.0 - smoothstep(0.55, 0.8, cd) * scan * 0.6; }
  if (leak > 0.0) { vec2 lp = vec2(0.15 + 0.7 * fract(time * 0.07), 0.25 + 0.2 * sin(time * 0.5)); float ld = distance(uv0 * vec2(dstA, 1.0), lp * vec2(dstA, 1.0)); col += vec3(1.0, 0.45, 0.15) * leak * 0.75 * exp(-ld * 2.6) + vec3(1.0, 0.85, 0.5) * leak * 0.2 * smoothstep(0.6, 1.0, uv0.x); }
  if (vignette > 0.0) { float d = distance(uv, vec2(0.5)); col *= 1.0 - smoothstep(0.35, 0.85, d) * vignette; }
  if (grain > 0.0) col += (rnd(uv * 997.0 + fract(time * 7.13)) - 0.5) * grain * 0.18;
  col = mix(col, flash.rgb, flash.a);
  if (bars > 0.0 && abs(uv0.y - 0.5) > 0.5 - bars * 0.13) col = vec3(0.0);
  o = vec4(clamp(col, 0.0, 1.0), opacity * ka);
}`;

const TR_HEAD = `precision highp float;
varying vec2 uv; uniform sampler2D from, to; uniform float progress, ratio;
vec4 getFromColor(vec2 u){ return texture2D(from, u); }
vec4 getToColor(vec2 u){ return texture2D(to, u); }
`;
const TR_VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const COPY_FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D tex; void main(){ o = texture(tex, uv); }`;

/** Curves {m,r,g,b: [[x,y]...]} -> 17 knots x 4 channels (flat array for uniform vec4 curve[17]); monotone cubic (Fritsch-Carlson). */
export function curveTable(cv) {
  const out = new Array(68);
  ['m', 'r', 'g', 'b'].forEach((ch, c) => { const f = curveFn(cv[ch]); for (let i = 0; i <= 16; i++) out[i * 4 + c] = f(i / 16); });
  return out;
}
export function curveFn(pts) {
  const P = [[0, 0], ...(pts || []).filter((q) => q[0] > 0 && q[0] < 1), [1, 1]].sort((a, b) => a[0] - b[0]);
  if (pts?.length) { const lo = pts.find((q) => q[0] <= 0), hi = pts.find((q) => q[0] >= 1); if (lo) P[0] = [0, lo[1]]; if (hi) P[P.length - 1] = [1, hi[1]]; }
  const n = P.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-6, P[i + 1][0] - P[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], t = a * a + b * b; if (t > 9) { const k = 3 / Math.sqrt(t); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; } }
  return (x) => { x = Math.min(1, Math.max(0, x)); let i = 0; while (i < n - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0] || 1e-6, t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return Math.min(1, Math.max(0, (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * m[i + 1])); };
}
export const DEFAULT_ADJ = { bright: 0, contrast: 0, satur: 0, exposure: 0, temp: 0, tint: 0, vignette: 0, grain: 0, fade: 0, highlights: 0, shadows: 0, sharpen: 0 };
export const DEFAULT_FX = { rgb: 0, glitch: 0, vhs: 0, zoomBlur: 0, bw: 0, invert: 0, mirror: 0, glow: 0, pixel: 0, poster: 0, hue: 0, split: 0, kaleido: 0, blurA: 0, scan: 0, leak: 0, bars: 0, duo: 0 };

let TRANSITIONS = null;
export async function loadTransitions(base = 'build/transitions.json') {
  if (!TRANSITIONS) TRANSITIONS = fetch(base).then((r) => r.json());
  return TRANSITIONS;
}

export class Compositor {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }));
    if (!gl) throw new Error('This device has no WebGL2: update Android System WebView / Chrome.');
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.clip = this.program(VS3, CLIP_FS);
    this.copy = this.program(VS3, COPY_FS);
    this.srcTex = this.tex2d(); this.luts = new Map(); this.trProgs = new Map(); this.fbos = [];
    this.resize(canvas.width, canvas.height);
  }
  program(vs, fs) {
    const gl = this.gl, sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, info.name), type: info.type, size: info.size }; }
    return { p, u };
  }
  tex2d() { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  resize(w, h) {
    const gl = this.gl; this.canvas.width = w; this.canvas.height = h; this.w = w; this.h = h;
    for (const f of this.fbos) { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex); }
    this.fbos = [0, 1].map(() => { const tex = this.tex2d(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { fb, tex }; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Register a LUT ({size, data}) under an id. */
  setLut(id, lut) {
    const gl = this.gl; let t = this.luts.get(id);
    if (!t) { t = gl.createTexture(); this.luts.set(id, t); }
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.CLAMP_TO_EDGE);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut.data);
  }
  bindQuad(prog) { const gl = this.gl; gl.useProgram(prog.p); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
  set(prog, name, v) {
    const u = prog.u[name]; if (!u) return; const gl = this.gl; const T = u.type;
    const ints = { [gl.INT]: 'uniform1i', [gl.BOOL]: 'uniform1i', [gl.SAMPLER_2D]: 'uniform1i', [gl.SAMPLER_3D]: 'uniform1i', [gl.INT_VEC2]: 'uniform2iv', [gl.INT_VEC3]: 'uniform3iv', [gl.INT_VEC4]: 'uniform4iv', [gl.BOOL_VEC2]: 'uniform2iv', [gl.BOOL_VEC3]: 'uniform3iv', [gl.BOOL_VEC4]: 'uniform4iv' };
    const floats = { [gl.FLOAT]: 1, [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4 };
    const arr = Array.isArray(v) ? v.map(Number) : [+v];
    if (ints[T]) { const n = T === gl.INT || T === gl.BOOL || T === gl.SAMPLER_2D || T === gl.SAMPLER_3D ? 1 : +ints[T][7]; if (n === 1) gl.uniform1i(u.loc, Math.round(arr[0] || 0)); else gl[ints[T]](u.loc, Array.from({ length: n }, (_, i) => Math.round(arr[i] ?? 0))); return; }
    const n = floats[T]; if (!n) return;
    if (u.size > 1) { const flat = new Float32Array(n * u.size); flat.set(arr.slice(0, flat.length)); gl[`uniform${n === 1 ? '1' : n}fv`](u.loc, flat); return; } // uniform arrays (curves)
    if (n === 1) gl.uniform1f(u.loc, arr[0] || 0); else gl[`uniform${n}fv`](u.loc, Array.from({ length: n }, (_, i) => arr[i] ?? (i === 3 ? 1 : 0)));
  }
  clear(target = null, rgb = [0, 0, 0], a = 1) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target === null ? null : this.fbos[target].fb); gl.viewport(0, 0, this.w, this.h); gl.clearColor(rgb[0], rgb[1], rgb[2], a); gl.clear(gl.COLOR_BUFFER_BIT); }
  /**
   * Draw one frame source into target (0/1 offscreen, or null = canvas).
   * p: {fit, scale, x, y, rot, flip, lut, lutAmt, adj, fx, flash, bg, bgColor, opacity, time}
   */
  drawSource(src, p = {}, target = null) {
    const gl = this.gl; if (!src) return;
    const sw = src.videoWidth || src.displayWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.displayHeight || src.naturalHeight || src.height;
    if (!sw || !sh) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { return; }
    const needMip = p.bg === 'blur' || (p.fx?.glow || 0) > 0 || (p.fx?.blurA || 0) > 0;
    if (needMip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (p.lut && p.lut !== 'none' && !this.luts.has(p.lut)) { const d = p.lut.startsWith('dv-') ? Compositor.dvSource?.(+p.lut.slice(3)) : Compositor.lutSource?.(p.lut); if (d) this.setLut(p.lut, d); }
    const lutTex = p.lut && p.lut !== 'none' ? this.luts.get(p.lut) : null;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, lutTex || null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target === null ? null : this.fbos[target].fb); gl.viewport(0, 0, this.w, this.h);
    const c = this.clip; this.bindQuad(c);
    const S = (k, v) => this.set(c, k, v);
    S('tex', 0); S('lut', 1); S('srcA', sw / sh); S('dstA', this.w / this.h); S('fitMode', p.fit === 'contain' ? 1 : 0);
    S('scale', p.scale ?? 1); S('rot', ((p.rot || 0) * Math.PI) / 180); S('off', [p.x || 0, p.y || 0]); S('flipX', p.flip ? 1 : 0);
    S('lutOn', lutTex ? 1 : 0); S('lutAmt', p.lutAmt ?? 1); S('time', p.time || 0); S('opacity', p.opacity ?? 1);
    const adj = { ...DEFAULT_ADJ, ...(p.adj || {}) }, fx = { ...DEFAULT_FX, ...(p.fx || {}) };
    for (const [k, v] of Object.entries(adj)) S(k, v);
    for (const [k, v] of Object.entries(fx)) S(k, v);
    const W = p.wheels || {}; S('lift', W.lift || [0, 0, 0]); S('gammaW', W.gamma || [0, 0, 0]); S('gain', W.gain || [0, 0, 0]);
    const cv = p.curves ? curveTable(p.curves) : null; S('curveOn', cv ? 1 : 0); if (cv) S('curve', cv);
    const ky = p.chroma?.on ? p.chroma : null; S('keyOn', ky ? 1 : 0); if (ky) { S('keyColor', ky.color || [0, 1, 0]); S('keySim', ky.sim ?? 0.4); S('keySmooth', ky.smooth ?? 0.1); S('keySpill', ky.spill ?? 0.5); }
    S('flash', p.flash || [1, 1, 1, 0]); S('bgMode', p.bg === 'blur' ? 1 : 0); S('bgColor', p.bgColor || [0, 0, 0]);
    if (!p.alpha && (p.opacity ?? 1) < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
  }
  async transitionProgram(name) {
    if (this.trProgs.has(name)) return this.trProgs.get(name);
    const all = await loadTransitions(); const t = all.find((x) => x.n === name);
    if (!t) throw new Error(`no transition ${name}`);
    let prog;
    try { prog = { ...this.program(TR_VS, TR_HEAD + t.g + '\nvoid main(){ gl_FragColor = transition(uv); }'), t }; }
    catch (e) { console.warn('transition failed to compile', name, e.message); prog = null; }
    this.trProgs.set(name, prog); return prog;
  }
  /** Mix offscreen 0 (from) and 1 (to) with a compiled transition onto the canvas. */
  drawTransition(prog, progress, params = {}) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    if (!prog) { this.blit(progress < 0.5 ? 0 : 1); return; }
    this.bindQuad(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbos[0].tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbos[1].tex);
    this.set(prog, 'from', 0); this.set(prog, 'to', 1);
    this.set(prog, 'progress', Math.min(1, Math.max(0, progress))); this.set(prog, 'ratio', this.w / this.h);
    for (const [k, v] of Object.entries({ ...prog.t.dp, ...params })) this.set(prog, k, v);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  blit(i) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    this.bindQuad(this.copy); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbos[i].tex); this.set(this.copy, 'tex', 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
Compositor.lutSource = builtinLut;
