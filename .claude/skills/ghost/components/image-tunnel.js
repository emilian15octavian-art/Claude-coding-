// <image-tunnel> - your images on a curved wall seen from inside. Drag, scroll sideways or use the arrow keys.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <image-tunnel aria-label="Recent work"><img src="a.webp" alt="Lemons"> ...</image-tunnel>
// Attributes: ratio (panel width / height, 0.8), drift (slow movement with a visible pause button).
// Style: height on the element, --panel (centre panel height as a share of the element, .36), --radius (px).
// Without WebGL2 it stays a plain row of images that scrolls sideways.

const VERT = `#version 300 es
in vec2 q; uniform float angle, half_w, focal, half_h; out vec2 uv; out float edge;
void main() {
  uv = q * .5 + .5;
  float a = clamp(angle + q.x * half_w, -1.5, 1.5);
  gl_Position = vec4(sin(a) * focal, q.y * half_h, 0., cos(a));
  edge = sin(a) * focal / max(cos(a), .001);
}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img; uniform float img_ratio, ratio, radius, show; in vec2 uv; in float edge; out vec4 color;
vec2 cover(vec2 p) {
  vec2 s = img_ratio > ratio ? vec2(ratio / img_ratio, 1.) : vec2(1., img_ratio / ratio);
  p = (p - .5) * s + .5; return vec2(p.x, 1. - p.y);
}
void main() {
  float e = smoothstep(.5, 1.05, abs(edge));
  vec3 sum = vec3(0.), weight = vec3(0.);
  for (int i = 0; i < 13; i++) {
    float t = float(i) / 6. - 1.;
    vec3 w = exp(-4. * (t - vec3(-.45, 0., .45)) * (t - vec3(-.45, 0., .45)));
    vec3 c = textureLod(img, cover(clamp(uv + vec2(t * e * .11, 0.), .002, .998)), e * 2.5).rgb;
    sum += c * w; weight += w;
  }
  vec3 c = mix(texture(img, cover(uv)).rgb, sum / weight, min(1., e * 3.));
  vec2 p = abs(uv - .5) * vec2(ratio, 1.) - vec2(ratio, 1.) * .5 + radius;
  float d = length(max(p, 0.)) + min(max(p.x, p.y), 0.) - radius;
  float soft = fwidth(d) + e * .02;
  float a = (1. - smoothstep(-soft, 0., d)) * show;
  color = vec4(c * a, a);
}`;

const sheet = `
:host { --panel: .36; --radius: 10; display: block; position: relative; height: 440px; overflow: hidden; touch-action: pan-y; }
:host([data-ready]) { cursor: grab; user-select: none; -webkit-user-select: none; }
:host([data-dragging]) { cursor: grabbing; }
:host(:focus-visible) { outline: 3px solid currentColor; outline-offset: -3px; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity .6s ease-out; pointer-events: none; }
:host([data-ready]) canvas { opacity: 1; }
.row { display: flex; gap: 12px; height: 100%; align-items: center; overflow-x: auto; }
:host([data-ready]) .row { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
::slotted(img) { height: 60%; width: auto; border-radius: 10px; flex: none; }
button { position: absolute; right: 16px; bottom: 16px; width: 44px; height: 44px; border: 0; border-radius: 50%;
  background: Canvas; color: CanvasText; font: 700 13px/1 system-ui; cursor: pointer; }
button:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
button[hidden] { display: none; }
svg { width: 14px; height: 14px; fill: currentColor; display: block; margin: auto; }
@media (prefers-reduced-motion: reduce) { canvas { transition: none; } }`;
const PAUSE = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z"/></svg>';
const PLAY = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z"/></svg>';
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class ImageTunnel extends (globalThis.HTMLElement ?? class {}) {
  #at = 0; #to = 0; #frame = 0; #last = 0; #visible = false; #paused = false; #items = []; #born = 0;

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' }).innerHTML =
        `<style>${sheet}</style><div class="row"><slot></slot></div><canvas aria-hidden="true"></canvas><button type="button" hidden></button>`;
    }
    this.off = new AbortController();
    const on = (target, type, fn, extra) => target.addEventListener(type, fn, { signal: this.off.signal, ...extra });
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    if (!this.hasAttribute('role')) this.setAttribute('role', 'group');

    this.canvas = this.shadowRoot.querySelector('canvas');
    this.button = this.shadowRoot.querySelector('button');
    if (!this.#setup()) return;

    this.button.hidden = !this.hasAttribute('drift') || calm.matches;
    this.#label();
    on(this.button, 'click', () => { this.#paused = !this.#paused; this.#label(); this.#wake(); });
    on(this.button, 'pointerdown', (e) => e.stopPropagation());

    let x = 0, speed = 0, held = null;
    on(this, 'pointerdown', (e) => {
      if (e.button) return;
      held = e.pointerId; x = e.clientX; speed = 0;
    });
    on(this, 'pointermove', (e) => {
      if (e.pointerId !== held) return;
      const step = e.clientX - x;
      if (!this.hasAttribute('data-dragging')) {
        if (Math.abs(step) < 4) return;
        this.setPointerCapture(held); this.toggleAttribute('data-dragging', true);
      }
      x = e.clientX; speed = speed * .6 + step * .4;
      this.#to -= step / this.#stepPx(); this.#wake();
    });
    const drop = (e) => {
      if (e.pointerId !== held) return;
      held = null;
      if (this.hasAttribute('data-dragging') && !calm.matches) this.#to -= speed * 9 / this.#stepPx();
      this.removeAttribute('data-dragging'); this.#wake();
    };
    on(this, 'pointerup', drop); on(this, 'pointercancel', drop);
    on(this, 'dragstart', (e) => e.preventDefault());
    on(this, 'wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); this.#to += e.deltaX / this.#stepPx(); this.#wake();
    }, { passive: false });
    on(this, 'keydown', (e) => {
      const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!way || e.target !== this) return;
      e.preventDefault(); this.#to = Math.round(this.#to) + way; this.#wake();
    });
    on(calm, 'change', () => { this.button.hidden = !this.hasAttribute('drift') || calm.matches; this.#wake(); });
    on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.removeAttribute('data-ready'); this.gl = null; });
    on(this.canvas, 'webglcontextrestored', () => this.#setup());

    this.sizer = new ResizeObserver(() => this.#wake()); this.sizer.observe(this);
    this.watcher = new IntersectionObserver(([e]) => { this.#visible = e.isIntersecting; this.#wake(); });
    this.watcher.observe(this);
    this.changes = new MutationObserver(() => this.#load()); this.changes.observe(this, { childList: true });
  }

  disconnectedCallback() {
    this.off?.abort(); this.sizer?.disconnect(); this.watcher?.disconnect(); this.changes?.disconnect();
    cancelAnimationFrame(this.#frame); this.#frame = 0; this.#visible = false;
  }

  #label() {
    this.button.innerHTML = this.#paused ? PLAY : PAUSE;
    this.button.setAttribute('aria-label', this.#paused ? 'Play movement' : 'Pause movement');
  }

  #setup() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl || gl.isContextLost()) return false;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    // One strip of 32 slices, so each panel really bends.
    const strip = [];
    for (let i = 0; i <= 32; i++) strip.push(i / 16 - 1, -1, i / 16 - 1, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
    const q = gl.getAttribLocation(program, 'q');
    gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.u = Object.fromEntries(['angle', 'half_w', 'focal', 'half_h', 'img_ratio', 'ratio', 'radius', 'show']
      .map((n) => [n, gl.getUniformLocation(program, n)]));
    this.gl = gl; this.#items = [];
    this.#load();
    return true;
  }

  async #load() {
    const gl = this.gl;
    if (!gl) return;
    const wanted = [...this.children].filter((el) => el.tagName === 'IMG');
    this.#items = wanted.map((el) => this.#items.find((i) => i.el === el) ?? { el });
    await Promise.all(this.#items.filter((i) => !i.texture).map(async (item) => {
      try {
        item.el.loading = 'eager';
        await item.el.decode();
        const { naturalWidth: w, naturalHeight: h } = item.el, k = Math.min(1, 1024 / Math.max(w, h));
        const pad = Object.assign(document.createElement('canvas'), { width: w * k, height: h * k });
        pad.getContext('2d').drawImage(item.el, 0, 0, pad.width, pad.height);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pad);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        item.ratio = w / h; item.texture = texture;
      } catch { /* A broken or cross-origin image (add crossorigin) is left out. */ }
    }));
    if (gl !== this.gl) return;
    this.ready = this.#items.filter((i) => i.texture);
    this.toggleAttribute('data-ready', this.ready.length > 0);
    this.#wake();
  }

  // Numbers that depend on size. The view narrows on small screens so panels stay readable.
  #shape() {
    const w = this.clientWidth || 1, h = this.clientHeight || 1, style = getComputedStyle(this);
    const view = (40 + 26 * Math.min(1, Math.max(0, (w - 360) / 900))) * Math.PI / 180;
    const focal = 1 / Math.tan(view), ratio = parseFloat(this.getAttribute('ratio')) || .8;
    const panel = (parseFloat(style.getPropertyValue('--panel')) || .36) * h;
    const wide = panel * ratio / (focal * w / 2);
    return { w, h, focal, ratio, panel, wide, slot: wide * 1.07, radius: (parseFloat(style.getPropertyValue('--radius')) || 0) / panel };
  }
  #stepPx() { const s = this.#shape(); return s.slot * s.focal * s.w / 2; }

  #wake() {
    if (this.#frame || !this.#visible || !this.ready?.length || !this.gl) return;
    this.#last = 0; this.#frame = requestAnimationFrame(this.#draw);
  }

  #draw = (now) => {
    this.#frame = 0;
    const gl = this.gl;
    if (!gl || !this.#visible) return;
    const dt = this.#last ? Math.min(.05, (now - this.#last) / 1000) : 1 / 60; this.#last = now;
    const drifting = this.hasAttribute('drift') && !this.#paused && !calm.matches && !this.matches('[data-dragging], :focus-visible');
    if (drifting) this.#to += dt * .12;
    this.#at = calm.matches ? this.#to : this.#at + (this.#to - this.#at) * (1 - Math.exp(-dt * 7));
    this.#born ||= now;
    const intro = calm.matches ? 1 : 1 - (1 - Math.min(1, (now - this.#born) / 1100)) ** 4;

    const s = this.#shape(), px = Math.min(2, devicePixelRatio || 1), n = this.ready.length;
    const cw = Math.round(s.w * px), ch = Math.round(s.h * px);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(this.u.half_w, s.wide / 2); gl.uniform1f(this.u.focal, s.focal);
    gl.uniform1f(this.u.half_h, s.panel / s.h); gl.uniform1f(this.u.ratio, s.ratio);
    gl.uniform1f(this.u.radius, s.radius); gl.uniform1f(this.u.show, intro);
    const reach = Math.ceil(1.45 / s.slot) + 1, first = Math.round(this.#at);
    for (let k = first - reach; k <= first + reach; k++) {
      const angle = (k - this.#at) * s.slot * (1 + (1 - intro) * .35);
      if (Math.abs(angle) - s.wide / 2 > 1.45) continue;
      const item = this.ready[((k % n) + n) % n];
      gl.bindTexture(gl.TEXTURE_2D, item.texture);
      gl.uniform1f(this.u.angle, angle); gl.uniform1f(this.u.img_ratio, item.ratio);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 66);
    }
    if (drifting || intro < 1 || Math.abs(this.#to - this.#at) > .0005) this.#frame = requestAnimationFrame(this.#draw);
  };
}
globalThis.customElements?.get('image-tunnel') ?? globalThis.customElements?.define('image-tunnel', ImageTunnel);
