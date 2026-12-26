// <sketch-reveal> - brush over a painting to uncover the drawing underneath. The paint flows back.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <sketch-reveal><img src="pear.webp" alt="A green pear"></sketch-reveal>
// The drawing is made from the image. To use your own, add a second one with the same crop:
//   <img slot="sketch" src="pear-drawing.webp" alt="">
// Attributes: brush (radius in px, 90), linger (ms a mark stays, 1400), ink, paper (any CSS colour), show (button label).
// The button shows the whole drawing, for keyboards and touch. Without script or canvas access the plain image stays.

const sheet = `
:host { display: block; position: relative; overflow: hidden; }
::slotted(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
slot[name="sketch"] { display: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
button { position: absolute; right: 12px; bottom: 12px; min-height: 44px; padding: 0 18px; border: 0; border-radius: 22px; font: inherit; font-size: 15px; font-weight: 600; background: var(--button, #17130f); color: var(--button-text, #fff); cursor: pointer; }
button:focus-visible { outline: 3px solid var(--button-text, #fff); outline-offset: -6px; }
button[hidden] { display: none; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const surface = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

// One rough, soft-edged brush mark, always the same so marks don't shimmer.
function brush() {
  const n = 256, c = surface(n, n), x = c.getContext('2d');
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI * 2, far = rand() * 78, r = 18 + rand() * 30, px = n / 2 + Math.cos(a) * far, py = n / 2 + Math.sin(a) * far;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgb(0 0 0 / .75)'); g.addColorStop(.6, 'rgb(0 0 0 / .4)'); g.addColorStop(1, 'rgb(0 0 0 / 0)');
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  }
  return c;
}
function rgb(value) {
  const x = surface(1, 1).getContext('2d');
  x.fillStyle = value; x.fillRect(0, 0, 1, 1);
  return x.getImageData(0, 0, 1, 1).data;
}
// A pencil drawing: ink goes wherever the picture is darker than its own blurred surroundings.
function draw(img, ink, paper) {
  const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = surface(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const out = x.getImageData(0, 0, w, h);
  const small = surface(Math.ceil(w / 10), Math.ceil(h / 10)), s = small.getContext('2d');
  s.imageSmoothingQuality = 'high'; s.drawImage(c, 0, 0, small.width, small.height);
  x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, w, h); x.drawImage(small, 0, 0, w, h);
  const soft = x.getImageData(0, 0, w, h).data, d = out.data;
  const tone = (a, i) => a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114;
  for (let i = 0; i < d.length; i += 4) {
    const t = tone(d, i), edge = Math.max(0, 1 - (t + 6) / (tone(soft, i) + 6));
    const line = Math.min(1, Math.max(0, edge - .025) * 5 + (1 - t / 255) * .16);
    for (let j = 0; j < 3; j++) d[i + j] = paper[j] + (ink[j] - paper[j]) * line;
  }
  x.putImageData(out, 0, 0);
  return c;
}

class SketchReveal extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['ink', 'paper', 'show'];
  #marks = []; #frame = 0; #all = 0; #last = 0; #job = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot><slot name="sketch"></slot><canvas aria-hidden="true"></canvas><button type="button" aria-pressed="false" hidden></button>`;
    this.canvas = this.shadowRoot.querySelector('canvas');
    this.button = this.shadowRoot.querySelector('button');
    this.off = new AbortController();
    const { signal } = this.off;
    this.addEventListener('pointermove', (e) => this.#mark(e, false), { signal });
    this.addEventListener('pointerdown', (e) => this.#mark(e, true), { signal });
    this.button.addEventListener('click', () => {
      this.button.setAttribute('aria-pressed', String(!this.open)); this.#wake();
    }, { signal });
    this.sizer = new ResizeObserver(() => this.#wake()); this.sizer.observe(this);
    // Making the drawing costs a few milliseconds, so it waits until the image is close.
    this.near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.near.disconnect(); this.#setup(); } }, { rootMargin: '400px' });
    this.near.observe(this);
    this.#label();
  }
  disconnectedCallback() {
    this.off?.abort(); this.sizer?.disconnect(); this.near?.disconnect(); this.#job++;
    cancelAnimationFrame(this.#frame); this.#frame = 0; this.#marks = [];
  }
  attributeChangedCallback(name) {
    if (!this.button) return;
    if (name === 'ink' || name === 'paper') { if (this.sketch) this.#setup(); } else this.#label();
  }
  get open() { return this.button?.getAttribute('aria-pressed') === 'true'; }
  #label() { this.button.textContent = this.getAttribute('show') || 'Show the drawing'; }
  #number(name, fallback) { const n = parseFloat(this.getAttribute(name)); return n > 0 ? n : fallback; }

  async #setup() {
    const job = ++this.#job, img = this.querySelector('img:not([slot])'), own = this.querySelector('img[slot="sketch"]');
    try {
      await Promise.all([img, own].filter(Boolean).map((i) => { i.loading = 'eager'; return i.decode(); }));
      if (job !== this.#job) return;
      this.sketch = own ?? draw(img, rgb(this.getAttribute('ink') || '#2b2119'), rgb(this.getAttribute('paper') || '#f1e8d6'));
      this.stamp ??= brush(); this.button.hidden = false; this.#wake();
    } catch { /* The plain image stays: it is broken or cross-origin (add crossorigin). */ }
  }
  #mark(e, press) {
    if (!this.sketch || this.open || e.composedPath().includes(this.button)) return;
    const b = this.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, r = this.#number('brush', 90), end = this.#marks.at(-1);
    // Marks are spaced by distance, so a fast stroke and a slow one look alike.
    if (!press && end && performance.now() - end.t < 120) {
      const far = Math.hypot(x - end.x, y - end.y), n = Math.floor(far / (r * .3));
      if (!n) { end.t = performance.now(); return; }
      for (let i = 1; i <= Math.min(n, 40); i++) this.#add(end.x + (x - end.x) * i / n, end.y + (y - end.y) * i / n, r);
    } else this.#add(x, y, press ? r * 1.5 : r);
    this.#wake();
  }
  #add(x, y, r) {
    this.#marks.push({ x, y, r, turn: (this.#marks.length * 2.4) % 6.28, t: performance.now(), from: performance.now() });
    if (this.#marks.length > 160) this.#marks.shift();
  }
  #wake() { if (!this.#frame && this.sketch) { this.#last = 0; this.#frame = requestAnimationFrame(this.#draw); } }
  #draw = (now) => {
    this.#frame = 0;
    const px = Math.min(2, devicePixelRatio || 1), w = this.clientWidth, h = this.clientHeight, ctx = this.canvas.getContext('2d');
    if (!w || !h) return;
    const cw = Math.round(w * px), ch = Math.round(h * px);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const linger = this.#number('linger', 1400), dt = this.#last ? Math.min(50, now - this.#last) : 16, goal = this.open ? 1 : 0;
    this.#last = now;
    this.#all = calm?.matches ? goal : goal > this.#all ? Math.min(1, this.#all + dt / 700) : Math.max(goal, this.#all - dt / 700);
    this.#marks = this.#marks.filter((m) => now - m.t < linger + 700);
    ctx.setTransform(px, 0, 0, px, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h);
    if (this.#all < 1) for (const m of this.#marks) {
      const grow = calm?.matches ? 1 : 1 - (1 - Math.min(1, Math.max(0, now - m.from) / 260)) ** 3, dry = Math.min(1, Math.max(0, now - m.t - linger) / 700), r = m.r * (.45 + .55 * grow) * (1 - dry * .35) * 1.25;
      ctx.globalAlpha = 1 - dry; ctx.translate(m.x, m.y); ctx.rotate(m.turn); ctx.drawImage(this.stamp, -r, -r, r * 2, r * 2); ctx.setTransform(px, 0, 0, px, 0, 0);
    }
    ctx.globalAlpha = 1;
    if (this.#all) {
      const eased = 1 - (1 - this.#all) ** 3, r = Math.hypot(w, h) * eased * 1.15, g = ctx.createRadialGradient(w, h, r * .82, w, h, Math.max(1, r));
      g.addColorStop(0, '#000'); g.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.fillStyle = this.#all === 1 ? '#000' : g; ctx.fillRect(0, 0, w, h);
    }
    // Keep the drawing only where there are marks, cropped the way object-fit: cover crops the image.
    const sw = this.sketch.naturalWidth || this.sketch.width, sh = this.sketch.naturalHeight || this.sketch.height, k = Math.max(w / sw, h / sh);
    ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(this.sketch, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
    if (this.#marks.length || this.#all !== goal) this.#frame = requestAnimationFrame(this.#draw);
  };
}
globalThis.customElements?.get('sketch-reveal') ?? globalThis.customElements?.define('sketch-reveal', SketchReveal);
