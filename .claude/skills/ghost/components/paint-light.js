// <paint-light> - a lamp in the pointer's hand: brushwork, cloth and stone catch the light as it moves.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <paint-light><img src="pear.webp" alt="A green pear"></paint-light>
// Attributes: relief (depth of the surface, 1), shine (0 matte to 1 varnished, .4), dim (how dark away from the lamp, .35), warm (lamp colour).
// The relief is guessed from the picture's own light and dark. For a truer surface add a normal map with the same crop:
//   <img slot="normal" src="pear-normal.webp" alt="">
// The picture is untouched until a pointer or finger is on it, and without WebGL2 it stays a plain image.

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
function texture(gl, unit, img) {
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img, bump; uniform vec2 size, lamp; uniform float ratio, on, relief, shine, dim, px; uniform bool mapped; uniform vec3 warm; out vec4 color;
// Crops the way object-fit: cover does.
vec2 cover(vec2 p, float ratio) { float box = size.x / size.y; vec2 s = ratio > box ? vec2(box / ratio, 1.) : vec2(1., ratio / box); vec2 uv = (p / size - .5) * s + .5; return vec2(uv.x, 1. - uv.y); }
float tone(vec2 p, float lod) { return dot(textureLod(img, cover(p, ratio), lod).rgb, vec3(.299, .587, .114)); }
float high(vec2 p) { float l = log2(px); return tone(p, l + 1.) * .4 + tone(p, l + 2.5) * .6; }
void main() {
  vec2 p = gl_FragCoord.xy; vec4 paint = texture(img, cover(p, ratio)); vec3 n;
  if (mapped) { n = texture(bump, cover(p, ratio)).xyz * 2. - 1.; n.xy *= relief; }
  else {
    float d = 2. * px; vec2 g = vec2(high(p - vec2(d, 0)) - high(p + vec2(d, 0)), high(p - vec2(0, d)) - high(p + vec2(0, d)));
    // Brushwork is a small change in tone, an outline is a big one. Near an outline the surface goes flat, or every shape gets a halo.
    float w = 9. * px, l = log2(px) + 2.5, lo = 1., hi = 0.;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7854, t = tone(p + w * vec2(cos(a), sin(a)), l); lo = min(lo, t); hi = max(hi, t); }
    g *= 1. - smoothstep(.05, .16, hi - lo);
    n = vec3(g * 1.5, .28 / max(relief, .01));
  }
  n = normalize(n);
  float reach = min(size.x, size.y); vec2 to = (lamp - p) / reach;
  vec3 l = normalize(vec3(to, .34)), h = normalize(l + vec3(0, 0, 1));
  float near = exp(-dot(to, to) * 3.2);
  // Only the difference from a flat surface is added, so the picture keeps its own light.
  float turn = dot(n, l) - l.z, glint = pow(max(dot(n, h), 0.), 40.) - pow(h.z, 40.);
  vec3 lit = paint.rgb * (1. + turn * 1.15 * near) * mix(1. - dim, 1.12, near) * mix(vec3(1), warm, near * .35);
  lit += warm * max(glint, 0.) * shine * near * .55 * paint.a;
  color = vec4(mix(paint.rgb, min(lit, vec3(paint.a)), on), paint.a);
}`;
const sheet = `
:host { display: block; position: relative; overflow: hidden; }
::slotted(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
slot[name="normal"] { display: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; visibility: hidden; }
:host([data-lit]) canvas { visibility: visible; }
:host([data-lit]) slot:not([name]) { opacity: 0; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class PaintLight extends (globalThis.HTMLElement ?? class {}) {
  #frame = 0; #last = 0; #on = 0; #goal = 0; #x = 0; #y = 0; #tx = 0; #ty = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot><slot name="normal"></slot><canvas aria-hidden="true"></canvas>`;
    this.canvas = this.shadowRoot.querySelector('canvas');
    this.off = new AbortController();
    const { signal } = this.off;
    const move = (e) => {
      const b = this.getBoundingClientRect(); this.#tx = e.clientX - b.left; this.#ty = b.bottom - e.clientY;
      if (!this.#on) { this.#x = this.#tx; this.#y = this.#ty; }
      this.#goal = 1; this.gl ? this.#wake() : this.#setup();
    };
    const leave = () => { this.#goal = 0; this.#wake(); };
    for (const type of ['pointerenter', 'pointermove', 'pointerdown']) this.addEventListener(type, move, { signal });
    this.addEventListener('pointerleave', leave, { signal }); this.addEventListener('pointercancel', leave, { signal });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.removeAttribute('data-lit'); this.gl = null; this.#on = 0; }, { signal });
    this.sizer = new ResizeObserver(() => { if (this.#on) this.#wake(); }); this.sizer.observe(this);
  }
  disconnectedCallback() { this.off?.abort(); this.sizer?.disconnect(); cancelAnimationFrame(this.#frame); this.#frame = 0; this.#on = this.#goal = 0; this.removeAttribute('data-lit'); }
  #number(name, fallback) { const n = parseFloat(this.getAttribute(name)); return n >= 0 ? n : fallback; }

  // WebGL starts on the first touch of the pointer, so a page of paintings costs nothing until then.
  async #setup() {
    if (this.busy) return;
    this.busy = true;
    const img = this.querySelector('img:not([slot])'), normal = this.querySelector('img[slot="normal"]');
    try {
      if (normal) normal.loading = 'eager';
      await Promise.all([img, normal].filter(Boolean).map((i) => i.decode()));
      const gl = this.canvas.getContext('webgl2', { antialias: false }), at = gl && !gl.isContextLost() && program(gl, FRAG);
      if (!at) return;
      this.u = Object.fromEntries(['img', 'bump', 'size', 'lamp', 'ratio', 'on', 'relief', 'shine', 'dim', 'px', 'mapped', 'warm'].map((n) => [n, at(n)]));
      texture(gl, 0, img); if (normal) texture(gl, 1, normal);
      gl.uniform1i(this.u.img, 0); gl.uniform1i(this.u.bump, normal ? 1 : 0); gl.uniform1i(this.u.mapped, normal ? 1 : 0);
      this.ratio = img.naturalWidth / img.naturalHeight; this.gl = gl; this.busy = false; this.#wake();
    } catch { /* The plain image stays: it is broken or cross-origin (add crossorigin). */ }
  }
  #warm() {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    c.fillStyle = this.getAttribute('warm') || '#ffe2b0'; c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
  }
  #wake() { if (!this.#frame && this.gl) this.#frame = requestAnimationFrame(this.#draw); }
  #draw = (now) => {
    this.#frame = 0;
    // Eased by time, so it feels the same on a slow laptop and a 120 Hz screen.
    const dt = now - this.#last < 250 ? (now - this.#last) / 1000 : .016, ease = (rate) => calm?.matches ? 1 : 1 - Math.exp(-rate * dt);
    this.#last = now;
    const gl = this.gl;
    if (!gl) return;
    const px = Math.min(2, devicePixelRatio || 1), w = Math.round(this.clientWidth * px), h = Math.round(this.clientHeight * px);
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.#on += (this.#goal - this.#on) * ease(9); this.#x += (this.#tx - this.#x) * ease(13); this.#y += (this.#ty - this.#y) * ease(13);
    if (Math.abs(this.#goal - this.#on) < .004) this.#on = this.#goal;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.u.size, w, h); gl.uniform2f(this.u.lamp, this.#x * px, this.#y * px);
    gl.uniform1f(this.u.ratio, this.ratio); gl.uniform1f(this.u.on, this.#on); gl.uniform1f(this.u.px, px);
    gl.uniform1f(this.u.relief, this.#number('relief', 1)); gl.uniform1f(this.u.shine, this.#number('shine', .4)); gl.uniform1f(this.u.dim, this.#number('dim', .35));
    gl.uniform3fv(this.u.warm, this.#warm());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.toggleAttribute('data-lit', this.#on > 0);
    if (this.#on !== this.#goal || Math.hypot(this.#tx - this.#x, this.#ty - this.#y) > .3) this.#wake();
  };
}
globalThis.customElements?.get('paint-light') ?? globalThis.customElements?.define('paint-light', PaintLight);
