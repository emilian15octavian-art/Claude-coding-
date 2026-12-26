// <print-image> - a photo printed in two inks: dots, dither or engraved lines. A lens shows the original.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <print-image mode="dots"><img src="pear.webp" alt="A green pear"></print-image>
// Attributes: mode ("dots", "dither", "lines"), cell (size in px, 7), ink, paper (any CSS colour), lens (px, 110; 0 for none).
// The lens follows the pointer. Without WebGL2 the plain image stays.

function program(gl, frag) {
  const p = gl.createProgram();
  const vert = `#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
  for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  return (name) => gl.getUniformLocation(p, name);
}

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img; uniform vec2 size, lens; uniform float ratio, cell, lens_r; uniform vec3 ink, paper; uniform vec2 levels; uniform int mode; out vec4 color;
vec3 photo(vec2 p, float lod) {
  vec2 uv = p / size; float box = size.x / size.y;
  vec2 s = ratio > box ? vec2(box / ratio, 1.) : vec2(1., ratio / box);
  uv = (uv - .5) * s + .5; return textureLod(img, vec2(uv.x, 1. - uv.y), lod).rgb;
}
float light(vec2 p) {
  float l = dot(photo(p, log2(cell)), vec3(.299, .587, .114));
  return clamp((l - levels.x) / (levels.y - levels.x), 0., 1.);
}
float bayer(ivec2 p) { int v = 0; for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v = v * 4 + ((x ^ y) * 2 + y); } return (float(v) + .5) / 64.; }
void main() {
  vec2 p = gl_FragCoord.xy; float on;
  if (mode == 1) { vec2 c = floor(p / cell); on = step(light((c + .5) * cell), bayer(ivec2(c) & 7)); }
  else if (mode == 2) {
    float y = p.y + sin(p.x / size.x * 9. + p.y / size.y * 4.) * cell * 1.4, row = (floor(y / cell) + .5) * cell;
    float w = (1. - light(vec2(p.x, row - (y - p.y)))) * cell * .56;
    on = 1. - smoothstep(w - .8, w + .8, abs(y - row));
  } else {
    mat2 turn = mat2(.7071, -.7071, .7071, .7071);
    vec2 g = turn * p, c = (floor(g / cell) + .5) * cell;
    float r = sqrt(1. - light(transpose(turn) * c)) * cell * .74;
    on = 1. - smoothstep(r - .8, r + .8, length(g - c));
  }
  vec3 k = mix(paper, ink, on);
  float d = length(p - lens);
  k = mix(photo(p, 0.), k, smoothstep(lens_r - 1.5, lens_r, d));
  color = vec4(k, 1.);
}`;
// The darkest and lightest tones that matter, so flat photos still print with contrast.
function levels(img) {
  const n = 48, ctx = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, n, n);
  const { data } = ctx.getImageData(0, 0, n, n), tones = [];
  for (let i = 0; i < data.length; i += 4) tones.push((data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114) / 255);
  tones.sort((a, b) => a - b);
  const low = tones[Math.floor(tones.length * .02)], high = tones[Math.floor(tones.length * .98)];
  return [low, Math.max(high, low + .1)];
}
const sheet = `
:host { display: block; position: relative; overflow: hidden; }
::slotted(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity .4s ease-out; pointer-events: none; }
:host([data-ready]) canvas { opacity: 1; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class PrintImage extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['mode', 'cell', 'ink', 'paper', 'lens'];
  #frame = 0; #r = 0; #goal = 0; #x = 0; #y = 0; #tx = 0; #ty = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot><canvas aria-hidden="true"></canvas>`;
    this.canvas = this.shadowRoot.querySelector('canvas');
    this.off = new AbortController();
    const { signal } = this.off;
    const move = (e) => {
      const b = this.getBoundingClientRect(); this.#tx = e.clientX - b.left; this.#ty = b.bottom - e.clientY;
      if (!this.#goal) { this.#x = this.#tx; this.#y = this.#ty; }
      this.#goal = parseFloat(this.getAttribute('lens') ?? 110); this.#wake();
    };
    const leave = () => { this.#goal = 0; this.#wake(); };
    this.addEventListener('pointermove', move, { signal }); this.addEventListener('pointerdown', move, { signal });
    this.addEventListener('pointerleave', leave, { signal }); this.addEventListener('pointercancel', leave, { signal });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.removeAttribute('data-ready'); this.gl = null; }, { signal });
    this.canvas.addEventListener('webglcontextrestored', () => this.#setup(), { signal });
    this.sizer = new ResizeObserver(() => this.#wake()); this.sizer.observe(this);
    this.#setup();
  }
  disconnectedCallback() { this.off?.abort(); this.sizer?.disconnect(); cancelAnimationFrame(this.#frame); this.#frame = 0; }
  attributeChangedCallback() { this.colors = null; this.#wake(); }

  async #setup() {
    const img = this.querySelector('img');
    try {
      await img.decode();
      const gl = this.canvas.getContext('webgl2', { antialias: false });
      const at = gl && !gl.isContextLost() && program(gl, FRAG);
      if (!at) return;
      this.u = Object.fromEntries(['size', 'lens', 'ratio', 'cell', 'lens_r', 'ink', 'paper', 'levels', 'mode'].map((n) => [n, at(n)]));
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.levels = levels(img);
      this.ratio = img.naturalWidth / img.naturalHeight; this.gl = gl;
      this.toggleAttribute('data-ready', true); this.#wake();
    } catch { /* The plain image stays: it is broken or cross-origin (add crossorigin). */ }
  }
  #color(value) {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    c.fillStyle = value; c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
  }
  #wake() { if (!this.#frame && this.gl) this.#frame = requestAnimationFrame(this.#draw); }
  #draw = () => {
    this.#frame = 0;
    const gl = this.gl;
    if (!gl) return;
    const px = Math.min(2, devicePixelRatio || 1), w = Math.round(this.clientWidth * px), h = Math.round(this.clientHeight * px), k = calm.matches ? 1 : .18;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.#r += (this.#goal - this.#r) * k; this.#x += (this.#tx - this.#x) * k * 1.6; this.#y += (this.#ty - this.#y) * k * 1.6;
    if (k === 1) { this.#x = this.#tx; this.#y = this.#ty; }
    this.colors ??= [this.#color(this.getAttribute('ink') || '#16130f'), this.#color(this.getAttribute('paper') || '#f4efe4')];
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.u.size, w, h); gl.uniform2f(this.u.lens, this.#x * px, this.#y * px);
    gl.uniform1f(this.u.lens_r, this.#r * px); gl.uniform1f(this.u.ratio, this.ratio);
    gl.uniform1f(this.u.cell, Math.max(2, parseFloat(this.getAttribute('cell')) || 7) * px);
    gl.uniform3fv(this.u.ink, this.colors[0]); gl.uniform3fv(this.u.paper, this.colors[1]);
    gl.uniform2fv(this.u.levels, this.levels);
    gl.uniform1i(this.u.mode, { dither: 1, lines: 2 }[this.getAttribute('mode')] ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (Math.abs(this.#goal - this.#r) > .2 || Math.hypot(this.#tx - this.#x, this.#ty - this.#y) > .3) this.#wake();
  };
}
globalThis.customElements?.get('print-image') ?? globalThis.customElements?.define('print-image', PrintImage);
