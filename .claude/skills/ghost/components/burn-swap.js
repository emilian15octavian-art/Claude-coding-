// <burn-swap> - one picture burns away and the next is behind it.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <burn-swap label="Burn the page"><img src="a.webp" alt="A pot"><img src="b.webp" alt="A cake"></burn-swap>
// Attributes: seconds (2.2), label (text of the button; leave it out and call swap() from your own control).
// Any number of images, shown in turn. Fires "swap" with detail.index when the next picture is in place.
// With reduced motion or without WebGL2 the picture simply changes. Screen readers only hear the visible one.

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
uniform sampler2D a, b; uniform vec2 size, ratios; uniform float t, px; out vec4 color;
// Crops the way object-fit: cover does.
vec2 cover(vec2 p, float ratio) { float box = size.x / size.y; vec2 s = ratio > box ? vec2(box / ratio, 1.) : vec2(1., ratio / box); vec2 uv = (p / size - .5) * s + .5; return vec2(uv.x, 1. - uv.y); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float rough(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 9.) * .08; }
void main() {
  vec2 p = gl_FragCoord.xy, q = p / min(size.x, size.y); float far = max(size.x, size.y) / min(size.x, size.y);
  // d: distance ahead of the fire in screen pixels. Above 0 is paper, below 0 is burnt.
  float edge = (q.x * .82 + q.y * .3) / (size.x / min(size.x, size.y) * .82 + size.y / min(size.x, size.y) * .3);
  float d = (edge + (rough(q * 3.2) - .5) * .34 + (rough(q * 17.) - .5) * .05 - mix(-.24, 1.24, t)) * min(size.x, size.y) * far / px;
  vec3 paper = texture(a, cover(p, ratios.x)).rgb, next = texture(b, cover(p, ratios.y)).rgb;
  float heat = .55 + .45 * noise(q * 9. + vec2(-t * 14., t * 9.));
  paper *= mix(vec3(.16, .08, .04), vec3(1), smoothstep(0., 46., d));
  vec3 k = mix(next * mix(.45, 1., smoothstep(0., 60., -d)), paper, smoothstep(-.8, .8, d));
  float line = exp(-abs(d) / (2.4 * heat + .6)), glow = exp(-abs(d) / 13.);
  k += vec3(1., .52, .13) * line * heat * 1.25 + vec3(.72, .17, .03) * glow * heat * .6;
  color = vec4(min(k, vec3(1)), 1.);
}`;
const sheet = `
:host { display: block; position: relative; overflow: hidden; }
::slotted(img) { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
::slotted(img:not([data-now])) { visibility: hidden; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; visibility: hidden; }
:host([data-burning]) canvas { visibility: visible; }
button { position: absolute; right: 12px; bottom: 12px; min-height: 44px; padding: 0 18px; border: 0; border-radius: 22px; font: inherit; font-size: 15px; font-weight: 600; background: var(--button, #17130f); color: var(--button-text, #fff); cursor: pointer; }
button:focus-visible { outline: 3px solid var(--button-text, #fff); outline-offset: -6px; }
button[hidden] { display: none; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class BurnSwap extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['label'];
  #frame = 0; #now = 0; #end = null;
  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot><canvas aria-hidden="true"></canvas><button type="button"></button>`;
      this.shadowRoot.querySelector('button').addEventListener('click', () => this.swap());
    }
    this.canvas = this.shadowRoot.querySelector('canvas');
    this.#label(); this.#show(this.#now);
  }
  disconnectedCallback() { this.#end?.(); }
  attributeChangedCallback() { if (this.shadowRoot) this.#label(); }
  get images() { return [...this.querySelectorAll(':scope > img')]; }
  #label() { const b = this.shadowRoot.querySelector('button'); b.textContent = this.getAttribute('label') ?? ''; b.hidden = !b.textContent; }
  #show(i) { this.#now = i; this.images.forEach((img, k) => img.toggleAttribute('data-now', k === i)); }

  async swap(to) {
    const list = this.images, next = to ?? (this.#now + 1) % list.length;
    if (this.busy || !list[next] || next === this.#now) return;
    this.busy = true;
    try {
      list[next].loading = 'eager';
      if (!calm.matches) { await Promise.all([list[this.#now].decode(), list[next].decode()]); await this.#burn(list[this.#now], list[next]); }
    } catch { /* No fire for a broken or cross-origin image; the picture still changes. */ }
    this.#show(next); this.removeAttribute('data-burning'); this.busy = false;
    this.dispatchEvent(new CustomEvent('swap', { detail: { index: next } }));
  }
  #burn(from, to) {
    // A fresh canvas each time: its context is given back when the fire is out.
    const canvas = this.canvas.cloneNode(), px = Math.min(2, devicePixelRatio || 1);
    this.canvas.replaceWith(canvas); this.canvas = canvas;
    canvas.width = Math.round(this.clientWidth * px); canvas.height = Math.round(this.clientHeight * px);
    const gl = canvas.getContext('webgl2', { antialias: false }), at = gl && program(gl, FRAG);
    if (!at) return;
    texture(gl, 0, from); texture(gl, 1, to);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1i(at('a'), 0); gl.uniform1i(at('b'), 1); gl.uniform1f(at('px'), px);
    gl.uniform2f(at('size'), canvas.width, canvas.height); gl.uniform2f(at('ratios'), from.naturalWidth / from.naturalHeight, to.naturalWidth / to.naturalHeight);
    const time = at('t'), length = (parseFloat(this.getAttribute('seconds')) || 2.2) * 1000;
    return new Promise((done) => {
      let start = 0;
      this.#end = () => { cancelAnimationFrame(this.#frame); this.#end = null; done(); setTimeout(() => gl.getExtension('WEBGL_lose_context')?.loseContext()); };
      const draw = (now) => {
        start ||= now;
        const t = Math.min(1, (now - start) / length);
        gl.uniform1f(time, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.toggleAttribute('data-burning', true);
        if (t < 1 && !gl.isContextLost()) this.#frame = requestAnimationFrame(draw); else this.#end();
      };
      this.#frame = requestAnimationFrame(draw);
    });
  }
}
globalThis.customElements?.get('burn-swap') ?? globalThis.customElements?.define('burn-swap', BurnSwap);
