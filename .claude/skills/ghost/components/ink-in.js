// <ink-in> - a drawing that inks itself in, once, when it comes into view. Dark lines first, pale wash last.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <ink-in from="left"><img src="map.webp" alt="A map of the coast"></ink-in>
// Attributes: from ("left", "right", "top", "bottom", "center"), seconds (2.4). Call replay() to run it again.
// Best with line art on a transparent background. Reserve its space with width and height on the <img>.
// The plain image shows without script or WebGL2, with reduced motion, and as soon as the ink is dry.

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
uniform sampler2D img; uniform vec2 size; uniform float ratio, t; uniform int from; out vec4 color;
// Crops the way object-fit: cover does.
vec2 cover(vec2 p, float ratio) { float box = size.x / size.y; vec2 s = ratio > box ? vec2(box / ratio, 1.) : vec2(1., ratio / box); vec2 uv = (p / size - .5) * s + .5; return vec2(uv.x, 1. - uv.y); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float rough(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 9.) * .08; }
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / size, q = p / min(size.x, size.y);
  vec4 ink = texture(img, cover(p, ratio));
  bool side = from < 2;
  float way = from == 0 ? uv.x : from == 1 ? 1. - uv.x : from == 2 ? 1. - uv.y : from == 3 ? uv.y : length((uv - .5) * size / length(size)) * 2.;
  // Bristles run along the stroke; the slow noise bends its front.
  float hair = noise(side ? vec2(q.x * 5., q.y * 70.) : vec2(q.x * 70., q.y * 5.));
  float front = way * .62 + (rough(q * 3.) - .5) * .3 + (hair - .5) * .09;
  float dark = ink.a * (1. - dot(ink.rgb / max(ink.a, .001), vec3(.299, .587, .114)));
  float wet = smoothstep(0., .1, t * 1.28 - .1 - front - (1. - dark) * .16);
  // Fresh ink sits a little darker before it dries.
  float fresh = wet * (1. - smoothstep(.1, .34, t * 1.28 - .1 - front));
  color = vec4(ink.rgb * (1. - fresh * .3), ink.a) * wet;
}`;
const sheet = `
:host { display: block; position: relative; }
::slotted(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
:host([data-wet]) slot { opacity: 0; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class InkIn extends (globalThis.HTMLElement ?? class {}) {
  #frame = 0; #start = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot>`;
    if (calm.matches || this.done) return;
    // Prepared a little early, played when a quarter of it can be seen.
    this.near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.near.disconnect(); this.#prepare(); } }, { rootMargin: '300px' });
    this.near.observe(this);
  }
  disconnectedCallback() { this.near?.disconnect(); this.seen?.disconnect(); this.#dry(); }
  replay() { if (calm.matches || !this.isConnected) return; this.near?.disconnect(); this.seen?.disconnect(); this.#dry(); this.#prepare(); }

  async #prepare() {
    const img = this.querySelector('img'), job = this.job = {};
    try {
      img.loading = 'eager'; await img.decode();
      if (job !== this.job || !this.isConnected) return;
      const canvas = this.canvas = document.createElement('canvas'), px = Math.min(2, devicePixelRatio || 1);
      canvas.setAttribute('aria-hidden', 'true');
      canvas.width = Math.round(this.clientWidth * px); canvas.height = Math.round(this.clientHeight * px);
      const gl = canvas.getContext('webgl2', { antialias: false }), at = gl && program(gl, FRAG);
      if (!at) return this.#dry();
      canvas.addEventListener('webglcontextlost', () => { if (canvas === this.canvas) this.#dry(); });
      texture(gl, 0, img);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at('size'), canvas.width, canvas.height); gl.uniform1f(at('ratio'), img.naturalWidth / img.naturalHeight);
      gl.uniform1i(at('from'), Math.max(0, ['left', 'right', 'top', 'bottom', 'center'].indexOf(this.getAttribute('from'))));
      this.gl = gl; this.t = at('t');
      this.shadowRoot.append(canvas); this.toggleAttribute('data-wet', true);
      this.seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.seen.disconnect(); this.#start = 0; this.#frame = requestAnimationFrame(this.#draw); } }, { threshold: .25 });
      this.seen.observe(this);
    } catch { this.#dry(); /* The plain image stays: it is broken or cross-origin (add crossorigin). */ }
  }
  #draw = (now) => {
    this.#start ||= now;
    const t = Math.min(1, (now - this.#start) / 1000 / (parseFloat(this.getAttribute('seconds')) || 2.4));
    this.gl.uniform1f(this.t, t); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    if (t < 1) this.#frame = requestAnimationFrame(this.#draw); else { this.done = true; this.#dry(); this.dispatchEvent(new Event('dry')); }
  };
  // Hands over to the real image and gives the WebGL context back.
  #dry() {
    cancelAnimationFrame(this.#frame); this.#frame = 0; this.job = null; this.removeAttribute('data-wet');
    const { canvas, gl } = this; this.canvas = this.gl = null;
    canvas?.remove(); gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
globalThis.customElements?.get('ink-in') ?? globalThis.customElements?.define('ink-in', InkIn);
