// <tint-card> - a card whose caption takes a faint tint from its own image.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <tint-card><a href="/pear"><img src="pear.webp" alt=""><h3>Pear</h3><p>Autumn</p></a></tint-card>
// Attributes: preview (a video address, fetched only on hover with a mouse).
// Style: --card-radius, --card-tint (strength, .16), --card-ratio (image shape, 4 / 3).

const sheet = document => {
  if (document.getElementById('tint-card-css')) return;
  const style = Object.assign(document.createElement('style'), { id: 'tint-card-css', textContent: `
@layer components {
  tint-card { display: block; position: relative; isolation: isolate; overflow: hidden; border-radius: var(--card-radius, 24px); border: 1px solid color-mix(in srgb, currentColor 12%, transparent); }
  tint-card::before { content: ""; position: absolute; inset: 0; z-index: -1; opacity: var(--card-tint, .16);
    background: radial-gradient(circle at 15% 90%, var(--tint-1, transparent), transparent 65%), radial-gradient(circle at 90% 85%, var(--tint-2, transparent), transparent 65%); }
  tint-card a { display: block; color: inherit; text-decoration: none; padding-bottom: 18px; }
  tint-card a:focus-visible { outline: 3px solid currentColor; outline-offset: -6px; border-radius: var(--card-radius, 24px); }
  tint-card .tint-media { display: block; position: relative; overflow: hidden; aspect-ratio: var(--card-ratio, 4 / 3); margin-bottom: 14px; }
  tint-card :is(img, video) { display: block; width: 100%; aspect-ratio: var(--card-ratio, 4 / 3); object-fit: cover; }
  tint-card video { position: absolute; inset: 0; opacity: 0; transition: opacity .45s ease-out; }
  tint-card video.on { opacity: 1; }
  tint-card :is(h1, h2, h3, h4, p) { margin: 0; padding-inline: 18px; }
  tint-card a > img { margin-bottom: 14px; }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    tint-card img { transition: scale .5s cubic-bezier(.16, 1, .3, 1); }
    tint-card:hover img { scale: 1.035; }
  }
}` });
  document.head.append(style);
};

// The strongest colour in the left and right half of a tiny copy of the image.
function tints(img) {
  const n = 16, pad = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const ctx = pad.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, n, n);
  const { data } = ctx.getImageData(0, 0, n, n);
  return [0, 1].map((side) => {
    const sum = [0, 0, 0]; let total = 0;
    for (let y = 0; y < n; y++) for (let x = side * n / 2; x < (side + 1) * n / 2; x++) {
      const p = (y * n + x) * 4, rgb = [data[p], data[p + 1], data[p + 2]];
      const weight = ((Math.max(...rgb) - Math.min(...rgb)) / 255) ** 2 + .001;
      rgb.forEach((v, i) => { sum[i] += v * weight; }); total += weight;
    }
    return `rgb(${sum.map((v) => Math.round(v / total)).join(' ')})`;
  });
}

class TintCard extends (globalThis.HTMLElement ?? class {}) {
  async connectedCallback() {
    sheet(document);
    this.off = new AbortController();
    const { signal } = this.off, img = this.querySelector('img');
    if (!img) return;
    if (this.getAttribute('preview')) {
      this.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#play(img); }, { signal });
      this.addEventListener('pointerleave', () => { this.video?.classList.remove('on'); this.video?.pause(); }, { signal });
    }
    try {
      if (!img.complete) await new Promise((done, fail) => { img.addEventListener('load', done, { once: true }); img.addEventListener('error', fail, { once: true }); });
      const [a, b] = tints(img);
      this.style.setProperty('--tint-1', a); this.style.setProperty('--tint-2', b);
    } catch { /* No tint for a broken or cross-origin image (add crossorigin). */ }
  }
  disconnectedCallback() { this.off?.abort(); }

  #play(img) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!this.video) {
      const box = Object.assign(document.createElement('span'), { className: 'tint-media' });
      this.video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, src: this.getAttribute('preview') });
      this.video.setAttribute('aria-hidden', 'true');
      this.video.addEventListener('playing', () => { if (this.matches(':hover')) this.video.classList.add('on'); });
      img.replaceWith(box); box.append(img, this.video);
    }
    this.video.play().then(() => this.video.classList.add('on')).catch(() => {});
  }
}
globalThis.customElements?.get('tint-card') ?? globalThis.customElements?.define('tint-card', TintCard);
