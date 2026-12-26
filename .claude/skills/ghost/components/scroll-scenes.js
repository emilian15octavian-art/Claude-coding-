// <scroll-scenes> - full-screen scenes that travel sideways, or fade, while the page scrolls down as usual.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <scroll-scenes><section aria-label="Arrival">...</section><section aria-label="Lunch">...</section></scroll-scenes>
// Attributes: hold (screens a scene rests, 1.15), move (screens between scenes, .85), mode ("slide" or "fade").
// Each scene gets --hold, 0 to 1, to drive its own details. The element fires "scenechange" with detail.scene.
// Everything comes from the scroll position, so refresh, Back and a dragged scrollbar all land on the right scene.
// Scenes stack as ordinary sections with reduced motion, without script, or when one is taller than the window.
// Style: --dot (colour of the dots), --dots (their distance from the bottom, 14px).
// No ancestor may have overflow: hidden or auto (use clip), or the stage can't stick.

const sheet = `
:host { display: block; position: relative; }
:host([data-on]) .stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }
:host([data-on]) ::slotted(*) { position: absolute !important; inset: 0; box-sizing: border-box; }
nav { display: none; }
:host([data-on]) nav { position: absolute; z-index: 2; left: 0; right: 0; bottom: var(--dots, 14px); display: flex; justify-content: center; }
button { width: 44px; height: 44px; padding: 0; border: 0; background: none; cursor: pointer; display: grid; place-items: center; }
button::before { content: ""; width: 10px; height: 10px; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--dot, currentColor); }
button[aria-current]::before { background: var(--dot, currentColor); }
button:focus-visible { outline: 3px solid var(--dot, currentColor); outline-offset: -8px; border-radius: 50%; }`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp = (n) => Math.min(1, Math.max(0, n));

class ScrollScenes extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['hold', 'move', 'mode'];
  #frame = 0; #now = -1;
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><div class="stage"><slot></slot><nav aria-label="Scenes"></nav></div>`;
    this.stage = this.shadowRoot.querySelector('.stage');
    this.nav = this.shadowRoot.querySelector('nav');
    this.off = new AbortController();
    const { signal } = this.off, wake = () => this.#wake();
    addEventListener('scroll', wake, { signal, passive: true });
    addEventListener('resize', () => this.#layout(), { signal });
    addEventListener('pageshow', wake, { signal });
    calm.addEventListener('change', () => this.#layout(), { signal });
    this.shadowRoot.querySelector('slot').addEventListener('slotchange', () => this.#layout(), { signal });
    // Fonts and images can make a scene taller than the window after the first look.
    this.addEventListener('load', () => this.#layout(), { signal, capture: true });
    document.fonts?.ready.then(() => this.isConnected && this.#layout());
    this.#layout();
  }
  disconnectedCallback() { this.off?.abort(); cancelAnimationFrame(this.#frame); this.#frame = 0; this.#release(); }
  attributeChangedCallback() { if (this.stage && this.isConnected) this.#layout(); }

  #number(name, fallback) { const n = parseFloat(this.getAttribute(name)); return n > 0 ? n : fallback; }
  #release() {
    this.removeAttribute('data-on'); this.style.height = '';
    for (const s of this.children) { s.inert = false; for (const p of ['transform', 'opacity', 'visibility', '--hold']) s.style.removeProperty(p); }
  }
  #layout() {
    const scenes = this.scenes = [...this.children];
    this.hold = this.#number('hold', 1.15); this.move = this.#number('move', .85);
    this.span = scenes.length * this.hold + (scenes.length - 1) * this.move;
    this.#release(); this.#now = -1;
    if (scenes.length < 2 || calm.matches) return;
    this.toggleAttribute('data-on', true);
    if (scenes.some((s) => s.scrollHeight > this.stage.clientHeight + 1)) return this.#release();
    this.style.height = `${(this.span + 1) * 100}vh`;
    if (this.nav.childElementCount !== scenes.length) this.nav.replaceChildren(...scenes.map((s, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button' });
      b.addEventListener('click', () => this.go(i));
      return b;
    }));
    scenes.forEach((s, i) => this.nav.children[i].setAttribute('aria-label', s.getAttribute('aria-label') || `Scene ${i + 1}`));
    this.#draw();
  }
  // Scrolls to the middle of a scene. Far jumps are instant, so the scenes between don't flash past.
  go(i) {
    if (!this.hasAttribute('data-on')) return this.scenes[i]?.scrollIntoView();
    const room = this.offsetHeight - this.stage.offsetHeight, at = i * (this.hold + this.move) + this.hold * .6;
    scrollTo({ top: scrollY + this.getBoundingClientRect().top + room * at / this.span, behavior: Math.abs(i - this.#now) > 1 ? 'instant' : 'smooth' });
  }
  #wake() { if (!this.#frame && this.hasAttribute('data-on')) this.#frame = requestAnimationFrame(this.#draw); }
  #draw = () => {
    this.#frame = 0;
    if (!this.hasAttribute('data-on')) return;
    const room = this.offsetHeight - this.stage.offsetHeight, u = clamp(-this.getBoundingClientRect().top / room) * this.span;
    const last = this.scenes.length - 1, step = this.hold + this.move, i = Math.min(last, Math.floor(u / step + 1e-6)), rest = u - i * step;
    const m = i === last ? 0 : clamp((rest - this.hold) / this.move), pos = i + m * m * (3 - 2 * m), now = Math.round(pos), fade = this.getAttribute('mode') === 'fade';
    this.scenes.forEach((s, k) => {
      const away = k - pos, seen = Math.abs(away) < .999;
      s.style.visibility = seen ? 'visible' : 'hidden';
      s.inert = k !== now;
      s.style.transform = fade ? 'none' : `translateX(${away * 100}%)`;
      s.style.opacity = fade ? (k > pos ? 1 - Math.min(1, away) : 1) : 1;
      s.style.setProperty('--hold', (k < i ? 1 : k > i ? 0 : clamp(rest / this.hold)).toFixed(4));
    });
    if (now === this.#now) return;
    this.#now = now;
    [...this.nav.children].forEach((b, k) => { if (k === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    this.dispatchEvent(new CustomEvent('scenechange', { detail: { scene: now } }));
  };
}
globalThis.customElements?.get('scroll-scenes') ?? globalThis.customElements?.define('scroll-scenes', ScrollScenes);
