// <horizon-glow> - a dark band with one light on the horizon that leans toward the pointer.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <horizon-glow><footer>...</footer></horizon-glow>
// Attributes: color (the light, any CSS colour), ground (the dark, any CSS colour). Style: min-height, padding.
// Nothing moves unless the pointer does. Without WebGL2 a CSS gradient takes its place.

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
uniform vec2 size; uniform float at, px; uniform vec3 tint, ground; out vec4 color;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 p = gl_FragCoord.xy / px, s = size / px;
  float R = max(s.x, 900.) * 1.5, top = min(s.y * .3, 190.);
  float x = p.x - s.x * .5, lx = (at - .5) * s.x;
  float curve = top - (R - sqrt(max(R * R - x * x, 0.)));
  float d = p.y - curve, away = abs(x - lx) / max(s.x, 640.);
  float near = exp(-away * away * 14.), wide = exp(-away * away * 3.);
  float rim = exp(-abs(d) / 1.6) * wide + exp(-abs(d) / 9.) * near * .8;
  float air = d > 0. ? exp(-d / (24. + 120. * near)) * (.16 * wide + .75 * near) : exp(d / 46.) * .62 * wide;
  float core = exp(-dot(vec2(x - lx, d * 1.25), vec2(x - lx, d * 1.25)) / 5200.);
  float grain = hash(floor(gl_FragCoord.xy / max(1., px * .75))) - .5;
  float lit = rim * .8 + air + core * .7;
  vec3 k = ground + tint * lit * (1. + grain * .55) + vec3(1.) * (core * .75 + rim * near * .5) + grain * .018;
  color = vec4(k, 1.);
}`;
const sheet = `
:host { display: block; position: relative; isolation: isolate; overflow: hidden; color: #fff;
  background: radial-gradient(60% 34% at 50% 100%, var(--glow-light), transparent), var(--glow-ground); }
canvas { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; opacity: 0; }
:host([data-ready]) canvas { opacity: 1; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class HorizonGlow extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['color', 'ground'];
  #frame = 0; #at = .5; #to = .5;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><canvas aria-hidden="true"></canvas><slot></slot>`;
    this.canvas = this.shadowRoot.querySelector('canvas');
    this.off = new AbortController();
    const { signal } = this.off;
    this.addEventListener('pointermove', (e) => {
      if (calm.matches || e.pointerType === 'touch') return;
      const b = this.getBoundingClientRect(); this.#to = .5 + ((e.clientX - b.left) / b.width - .5) * .7; this.#wake();
    }, { signal });
    this.addEventListener('pointerleave', () => { this.#to = .5; this.#wake(); }, { signal });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.removeAttribute('data-ready'); this.gl = null; }, { signal });
    this.canvas.addEventListener('webglcontextrestored', () => this.#setup(), { signal });
    this.sizer = new ResizeObserver(() => this.#wake()); this.sizer.observe(this);
    this.attributeChangedCallback(); this.#setup();
  }
  disconnectedCallback() { this.off?.abort(); this.sizer?.disconnect(); cancelAnimationFrame(this.#frame); this.#frame = 0; }
  attributeChangedCallback() {
    const read = (value) => {
      const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
      c.fillStyle = value; c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
    };
    const light = this.getAttribute('color') || '#ff6a2b', ground = this.getAttribute('ground') || '#0c0a0b';
    this.style.setProperty('--glow-light', light); this.style.setProperty('--glow-ground', ground);
    this.colors = [read(light), read(ground)]; this.#wake();
  }
  #setup() {
    const gl = this.canvas.getContext('webgl2', { antialias: false });
    const at = gl && !gl.isContextLost() && program(gl, FRAG);
    if (!at) return;
    this.u = Object.fromEntries(['size', 'at', 'px', 'tint', 'ground'].map((n) => [n, at(n)]));
    this.gl = gl; this.toggleAttribute('data-ready', true); this.#wake();
  }
  #wake() { if (!this.#frame && this.gl) this.#frame = requestAnimationFrame(this.#draw); }
  #draw = () => {
    this.#frame = 0;
    const gl = this.gl;
    if (!gl) return;
    const px = Math.min(1.5, devicePixelRatio || 1), w = Math.round(this.clientWidth * px), h = Math.round(this.clientHeight * px);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.#at += (this.#to - this.#at) * (calm.matches ? 1 : .07);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.u.size, w, h); gl.uniform1f(this.u.px, px); gl.uniform1f(this.u.at, this.#at);
    gl.uniform3fv(this.u.tint, this.colors[0]); gl.uniform3fv(this.u.ground, this.colors[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (Math.abs(this.#to - this.#at) > .0005) this.#wake();
  };
}
globalThis.customElements?.get('horizon-glow') ?? globalThis.customElements?.define('horizon-glow', HorizonGlow);
