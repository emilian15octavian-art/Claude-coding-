// <edge-light> - one light follows the pointer and catches the edges of every card near it, across the gaps.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <edge-light class="grid"><article>...</article><article>...</article></edge-light>
// Lay the cards out on the element itself (grid or flex). The light is drawn above them and never blocks a click.
// Style: --light (colour), --reach (radius, 260px), --edge (thickness, 1.5px), --wash (light on the surface, 7%).
// Mouse only: touch, reduced motion and forced colours keep the plain cards, so they need their own border.

const sheet = `
:host { display: block; position: relative; }
.light { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .3s ease-out; }
.light.on { opacity: 1; }
i { position: absolute; --at: var(--reach, 260px) circle at var(--x) var(--y);
  background: radial-gradient(var(--at), color-mix(in srgb, var(--light, #fff) var(--wash, 7%), transparent), transparent); }
i::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: var(--edge, 1.5px);
  background: radial-gradient(var(--at), var(--light, #fff), transparent);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
@media (hover: none), (prefers-reduced-motion: reduce), (forced-colors: active) { .light { display: none; } }`;

class EdgeLight extends (globalThis.HTMLElement ?? class {}) {
  #frame = 0; #x = 0; #y = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><slot></slot><div class="light" aria-hidden="true"></div>`;
    this.light = this.shadowRoot.querySelector('.light');
    this.off = new AbortController();
    const { signal } = this.off, out = () => this.light.classList.remove('on');
    // Listening on the window lets the light arrive before the pointer reaches the first card.
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { this.#x = e.clientX; this.#y = e.clientY; this.#wake(); } }, { signal, passive: true });
    addEventListener('scroll', () => { if (this.light.classList.contains('on')) this.#wake(); }, { signal, passive: true });
    addEventListener('blur', out, { signal }); document.documentElement.addEventListener('pointerleave', out, { signal });
    this.sizer = new ResizeObserver(() => this.#place());
    this.shadowRoot.querySelector('slot').addEventListener('slotchange', () => this.#watch(), { signal });
    this.#watch();
  }
  disconnectedCallback() { this.off?.abort(); this.sizer?.disconnect(); cancelAnimationFrame(this.#frame); this.#frame = 0; }
  #watch() {
    this.sizer.disconnect(); this.sizer.observe(this);
    for (const card of this.children) this.sizer.observe(card);
    this.light.replaceChildren(...[...this.children].map(() => document.createElement('i')));
    this.#place();
  }
  #place() {
    const cards = [...this.children], shape = cards.map((c) => [c.offsetLeft, c.offsetTop, c.offsetWidth, c.offsetHeight, getComputedStyle(c).borderRadius]);
    shape.forEach(([x, y, w, h, r], i) => { if (this.light.children[i]) this.light.children[i].style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}`; });
  }
  #wake() { this.#frame ||= requestAnimationFrame(this.#draw); }
  #draw = () => {
    this.#frame = 0;
    const b = this.getBoundingClientRect(), x = this.#x - b.left, y = this.#y - b.top, reach = parseFloat(getComputedStyle(this).getPropertyValue('--reach')) || 260;
    const near = x > -reach && y > -reach && x < b.width + reach && y < b.height + reach;
    this.light.classList.toggle('on', near);
    // The same point is given to every card, even from outside it, so facing edges light up together.
    if (near) for (const i of this.light.children) { i.style.setProperty('--x', `${x - i.offsetLeft}px`); i.style.setProperty('--y', `${y - i.offsetTop}px`); }
  };
}
globalThis.customElements?.get('edge-light') ?? globalThis.customElements?.define('edge-light', EdgeLight);
