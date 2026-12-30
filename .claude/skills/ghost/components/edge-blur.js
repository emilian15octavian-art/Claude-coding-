// <edge-blur> - the page melts into the bottom or top of the window instead of being cut.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <edge-blur></edge-blur>  Attributes: edge ("bottom" or "top"). Style: --size (96px).
// It fades out by itself when there is nothing more to scroll on that side.

const layers = [1, 2, 4, 8, 16, 28].map((blur, i) => {
  const from = i * 16;
  const mask = `linear-gradient(var(--way), transparent ${from}%, #000 ${from + 16}%, #000 ${from + 32}%, transparent ${from + 48}%)`;
  return `<i style="-webkit-backdrop-filter:blur(${blur}px);backdrop-filter:blur(${blur}px);-webkit-mask-image:${mask};mask-image:${mask}"></i>`;
}).join('');
const sheet = `
:host { --way: to bottom; position: fixed; inset: auto 0 0; height: var(--size, 96px); z-index: 20; pointer-events: none; transition: opacity .25s ease-out, visibility .25s; }
:host([edge="top"]) { --way: to top; inset: 0 0 auto; }
:host([data-end]) { opacity: 0; visibility: hidden; }
i { position: absolute; inset: 0; }
@media (prefers-reduced-transparency: reduce) { :host { display: none; } }`;

class EdgeBlur extends (globalThis.HTMLElement ?? class {}) {
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style>${layers}`;
    this.setAttribute('aria-hidden', 'true');
    this.off = new AbortController();
    const check = () => {
      const page = document.scrollingElement, top = this.getAttribute('edge') === 'top';
      this.toggleAttribute('data-end', (top ? page.scrollTop : page.scrollHeight - page.clientHeight - page.scrollTop) < 48);
    };
    addEventListener('scroll', check, { passive: true, signal: this.off.signal });
    addEventListener('resize', check, { signal: this.off.signal });
    this.sizer = new ResizeObserver(check); this.sizer.observe(document.body);
    check();
  }
  disconnectedCallback() { this.off?.abort(); this.sizer?.disconnect(); }
}
globalThis.customElements?.get('edge-blur') ?? globalThis.customElements?.define('edge-blur', EdgeBlur);
