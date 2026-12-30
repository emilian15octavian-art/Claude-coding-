// <image-wall> - columns of images that slide past each other as the page scrolls.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <image-wall><img src="a.webp" alt="Lemons"> ...</image-wall>
// Attributes: columns (6 on wide screens), drift (moves by itself, with a visible pause button).
// Style: height on the element, --gap (14px), --tile-ratio (4 / 5), --tile-radius (14px).

const sheet = `
:host { display: block; position: relative; height: 520px; overflow: hidden;
  --fade: linear-gradient(transparent, #000 22%, #000 78%, transparent); }
.wall { position: absolute; inset: 0 -4%; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: var(--gap, 14px); -webkit-mask-image: var(--fade); mask-image: var(--fade); }
.col { min-width: 0; will-change: transform; }
.col img { display: block; width: 100%; aspect-ratio: var(--tile-ratio, 4 / 5); object-fit: cover; border-radius: var(--tile-radius, 14px); margin-bottom: var(--gap, 14px); }
.real { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
button { position: absolute; right: 16px; bottom: 16px; min-width: 72px; min-height: 44px; border: 0; border-radius: 22px; padding: 0 18px; font: 600 15px/1 system-ui; background: Canvas; color: CanvasText; cursor: pointer; }
button:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
button[hidden] { display: none; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

class ImageWall extends (globalThis.HTMLElement ?? class {}) {
  #frame = 0; #seen = false; #time = 0; #last = 0; #paused = false;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML =
      `<style>${sheet}</style><div class="real"><slot></slot></div><div class="wall" aria-hidden="true"></div><button type="button">Pause</button>`;
    this.wall = this.shadowRoot.querySelector('.wall');
    const button = this.shadowRoot.querySelector('button');
    this.off = new AbortController();
    const { signal } = this.off;
    const motion = () => { button.hidden = !this.hasAttribute('drift') || calm.matches; this.#wake(); };
    button.addEventListener('click', () => { this.#paused = !this.#paused; button.textContent = this.#paused ? 'Play' : 'Pause'; this.#wake(); }, { signal });
    calm.addEventListener('change', motion, { signal });
    addEventListener('scroll', () => this.#wake(), { passive: true, signal });
    this.sizer = new ResizeObserver(() => this.#build()); this.sizer.observe(this);
    this.changes = new MutationObserver(() => { this.n = 0; this.#build(); }); this.changes.observe(this, { childList: true });
    this.watcher = new IntersectionObserver(([e]) => { this.#seen = e.isIntersecting; this.#wake(); }, { rootMargin: '100px' });
    this.watcher.observe(this);
    motion();
  }
  disconnectedCallback() { this.off?.abort(); for (const o of [this.sizer, this.changes, this.watcher]) o?.disconnect(); cancelAnimationFrame(this.#frame); this.#frame = 0; }

  #build() {
    const w = this.clientWidth, most = parseInt(this.getAttribute('columns')) || 6;
    const n = Math.min(most, w < 560 ? 3 : w < 960 ? 4 : 6);
    if (n !== this.n) {
      this.n = n; this.wall.style.setProperty('--n', n);
      const images = [...this.children].filter((c) => c.tagName === 'IMG');
      if (!images.length) return;
      this.wall.replaceChildren(...Array.from({ length: n }, (_, c) => {
        const col = Object.assign(document.createElement('div'), { className: 'col' });
        // Every column starts at a different picture, and holds its list twice for a seamless loop.
        const size = Math.max(4, Math.ceil(images.length / 2));
        const list = Array.from({ length: size }, (_, i) => images[(c * 5 + i) % images.length]);
        for (const img of [...list, ...list]) col.append(Object.assign(new Image(), { src: img.currentSrc || img.src, alt: '', draggable: false }));
        return col;
      }));
    }
    this.#wake();
  }
  #wake() { if (!this.#frame && this.#seen) { this.#last = 0; this.#frame = requestAnimationFrame(this.#move); } }
  #move = (now) => {
    this.#frame = 0;
    if (!this.#seen) return;
    const drifting = this.hasAttribute('drift') && !this.#paused && !calm.matches;
    if (drifting && this.#last) this.#time += Math.min(50, now - this.#last) * .022;
    this.#last = now;
    const box = this.getBoundingClientRect();
    const scroll = calm.matches ? 0 : (innerHeight - box.top) * .22;
    [...this.wall.children].forEach((col, i) => {
      const half = col.scrollHeight / 2 || 1, go = (this.#time + scroll + i * 90) % half, y = ((go % half) + half) % half;
      col.style.transform = `translate3d(0, ${i % 2 ? y - half : -y}px, 0)`;
    });
    if (drifting) this.#frame = requestAnimationFrame(this.#move);
  };
}
globalThis.customElements?.get('image-wall') ?? globalThis.customElements?.define('image-wall', ImageWall);
