/* <scroll-film> : a film that follows the scroll, forward and back.
   Part of Ghost Scroll by Federico Vietti (@effe-exe), CC BY 4.0.

   <scroll-film src="/film/" screens="1.45">
     <section><picture>…still 0…</picture><h1>Words of scene 0</h1></section>
     <section>…</section>          one section per key frame: clips + 1
   </scroll-film>

   src       folder with manifest.json and the packs made by pack-film.py
             set "v" is used on tall windows, "o" on wide ones
   screens   how many screens of scroll each clip lasts
   Without script, with reduced motion or with data saving on, the sections simply follow each
   other with their own still picture. Each still is the first <img> of its section.
   Events: "film" with detail.at (0 … clips) at every step. film.goTo(at) scrolls there. */
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const css = `
scroll-film{display:block;position:relative}
scroll-film>.sf-stage{display:none}
scroll-film[live]{height:calc(var(--sf-screens)*100svh)}
scroll-film[live]>.sf-stage{display:block;position:sticky;top:0;height:100svh;overflow:clip}
scroll-film[live] canvas{position:absolute;inset:0;width:100%;height:100%}
scroll-film[live] .sf-stage>section{position:absolute;inset:0;opacity:0}
scroll-film[live] .sf-stage>section[inert]{visibility:hidden}
scroll-film[live] .sf-stage>section>picture:first-child,scroll-film[live] .sf-stage>section>img:first-child{display:none}`;

class Packs {
  constructor(base, name, scenes, version, type, wake) {
    Object.assign(this, { base, name, scenes, version, type, wake, blobs: [], ready: new Map(), busy: new Set(), start: [0] });
    for (const n of scenes) this.start.push(this.start.at(-1) + n);
  }
  async load(from) {                                    // nearest clip first
    const order = [...this.scenes.keys()].sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || b - a);
    for (const i of order) {
      if (this.closed) return;
      try {
        const r = await fetch(`${this.base}${this.name}-${i + 1}.bin?v=${this.version}`);
        if (!r.ok) throw new Error(r.status);
        const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true);
        let o = 4 + n;
        JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))).forEach((len, k) => {
          const at = this.start[i] + k; this.blobs[at] = len ? new Blob([new Uint8Array(b, o, len)], { type: this.type }) : this.blobs[at - 1]; o += len;
        });
        this.wake();
      } catch { /* the stills stay on screen for this clip */ }
    }
  }
  index(p) { const k = Math.min(this.scenes.length - 1, Math.floor(p)); return this.start[k] + Math.min(this.scenes[k] - 1, Math.floor((p - k) * this.scenes[k])); }
  frame(i) {                                            // decode around i, keep few in memory
    for (let d = 0; d < 10; d++) for (const j of [i + d, i - d]) if (this.blobs[j] && !this.ready.has(j) && !this.busy.has(j) && this.busy.size < 6) {
      this.busy.add(j);
      createImageBitmap(this.blobs[j]).then((b) => { this.busy.delete(j); if (this.closed) return b.close(); this.ready.set(j, b); this.wake(); }, () => this.busy.delete(j));
    }
    for (const [j, b] of this.ready) if (Math.abs(j - i) > 16) { b.close(); this.ready.delete(j); }
    for (let d = 0; d < 9; d++) for (const j of [i - d, i + d]) if (this.ready.has(j)) return [j, this.ready.get(j)];
  }
  close() { this.closed = true; this.ready.forEach((b) => b.close()); this.ready.clear(); this.blobs = []; }
}

class ScrollFilm extends HTMLElement {
  connectedCallback() {
    if (this.stage) return this.wire();
    if (!document.getElementById('sf-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'sf-css', textContent: css }));
    this.scenes = [...this.children].filter((c) => c.localName === 'section');
    this.last = this.scenes.length - 1;
    this.stage = Object.assign(document.createElement('div'), { className: 'sf-stage' });
    this.canvas = document.createElement('canvas'); this.canvas.setAttribute('aria-hidden', 'true');
    this.cx = this.canvas.getContext('2d', { alpha: false });
    this.stage.append(this.canvas); this.append(this.stage);
    this.base = new URL(this.getAttribute('src').replace(/\/?$/, '/'), location).href;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)'); this.wide = matchMedia('(min-aspect-ratio: 1/1)');
    this.pos = 0; this.wire();
  }
  wire() {
    this.off = new AbortController(); const o = { signal: this.off.signal };
    addEventListener('scroll', () => this.wake(), { passive: true, ...o }); addEventListener('pageshow', () => this.wake(), o);
    this.calm.addEventListener('change', () => this.begin(), o); this.wide.addEventListener('change', () => this.live && this.pick(), o);
    this.sizes = new ResizeObserver(() => this.measure()); this.sizes.observe(this.stage); this.begin();
  }
  disconnectedCallback() { this.off.abort(); this.sizes.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; this.packs?.close(); this.packs = null; }
  begin() {
    this.live = !this.calm.matches && !navigator.connection?.saveData;
    this.toggleAttribute('live', this.live);
    this.style.setProperty('--sf-screens', this.last * (Number(this.getAttribute('screens')) || 1.45) + 1);
    if (this.live) { this.stage.append(...this.scenes); this.pick(); this.measure(); return; }
    this.packs?.close(); this.packs = null; this.prepend(...this.scenes);
    for (const s of this.scenes) { s.inert = false; s.style.opacity = ''; }
  }
  async pick() {
    const name = this.wide.matches ? 'o' : 'v'; this.packs?.close(); this.packs = null; this.key = '';
    this.stills = this.scenes.map((s) => { const el = s.querySelector('img'), im = new Image(); im.onload = () => this.wake(); if (el) { im.src = el.closest('picture')?.querySelector(`source[data-set="${name}"]`)?.srcset || el.src; } return im; });
    this.map ??= fetch(this.base + 'manifest.json').then((r) => r.ok ? r.json() : null).catch(() => null);
    const m = await this.map; if (!m?.[name] || !this.live || this.packs || (this.wide.matches ? 'o' : 'v') !== name) return;
    this.packs = new Packs(this.base, name, m[name].scene, m.versione, m.tipo || 'image/webp', () => this.wake()); this.packs.load(Math.min(this.last - 1, Math.floor(this.pos)));
  }
  measure() {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(this.stage.clientWidth * d), h = Math.round(this.stage.clientHeight * d);
    if (w && (this.canvas.width !== w || this.canvas.height !== h)) { this.canvas.width = w; this.canvas.height = h; this.key = ''; } this.wake();
  }
  lay(im, zoom = 1, alpha = 1) {
    const { canvas: c, cx } = this, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(c.width / iw, c.height / ih) * zoom;
    cx.globalAlpha = alpha; cx.drawImage(im, (c.width - iw * s) / 2, (c.height - ih * s) / 2, iw * s, ih * s); cx.globalAlpha = 1;
  }
  paint(p) {
    const f = this.packs?.frame(this.packs.index(p));
    if (f) { if (this.key !== 'f' + f[0]) { this.key = 'f' + f[0]; this.lay(f[1]); } return; }
    const k = Math.min(this.last, Math.floor(p)), q = p - k, a = this.stills[k], b = this.stills[k + 1], key = `s${k}${q.toFixed(3)}${!!a?.naturalWidth}${!!b?.naturalWidth}`;
    if (key === this.key) return; this.key = key;
    if (a?.naturalWidth) this.lay(a, 1 + q * q * 1.5);
    if (b?.naturalWidth && q > .55) this.lay(b, 1.35 - .35 * clamp((q - .55) / .45), clamp((q - .55) / .2));
  }
  words(u) {                                            // read while the picture rests, gone before the next move
    this.scenes.forEach((s, k) => { const d = u - k, v = k === 0 ? 1 - clamp((d - .16) / .1) : k === this.last ? clamp((d + .2) / .12) : Math.min(clamp((d + .26) / .1), 1 - clamp((d - .2) / .1)); s.style.opacity = v; s.inert = v < .5; });
  }
  step() {
    this.raf = 0; const r = this.getBoundingClientRect(); if (!this.live || r.bottom < -50 || r.top > innerHeight * 1.5) return;
    const u = clamp(-r.top / Math.max(1, r.height - innerHeight)) * this.last, k = Math.min(this.last - 1, Math.floor(u)), q = u - k;
    const goal = k + q - Math.sin(q * 2 * Math.PI) * .1;  // the film slows down around every key frame
    this.pos += (goal - this.pos) * (Math.abs(goal - this.pos) > 1.5 ? 1 : .2); if (Math.abs(goal - this.pos) < .0015) this.pos = goal;
    this.words(u); this.paint(this.pos); this.dispatchEvent(new CustomEvent('film', { detail: { at: u } })); if (this.pos !== goal) this.wake();
  }
  wake() { if (this.live && !this.raf) this.raf = requestAnimationFrame(() => this.step()); }
  goTo(at) { const r = this.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * at / this.last }); }
}
customElements.define('scroll-film', ScrollFilm);
