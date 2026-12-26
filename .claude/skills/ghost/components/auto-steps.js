// <auto-steps> - steps that explain themselves one at a time beside a live scene. A click takes over.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <auto-steps seconds="6">
//   <div data-step="Photograph the page">One photo is enough.</div>  <div data-scene>...</div>
//   <div data-step="Check the words">...</div>                       <div data-scene>...</div>
// </auto-steps>
// The active scene carries data-active, so your own CSS can act the step out.
// It pauses on hover, on focus and off screen, and stops for good after a click.

const sheet = `
:host { display: block; container-type: inline-size; }
.wrap { display: grid; gap: 24px 48px; }
@container (min-width: 720px) { .wrap { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); align-items: center; } }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
li { position: relative; padding-left: 26px; }
li::before, .line { content: ""; position: absolute; left: 4px; top: 14px; bottom: 6px; width: 3px; border-radius: 3px; background: color-mix(in srgb, currentColor 16%, transparent); }
.line { background: currentColor; transform: scaleY(0); transform-origin: top; }
.on .line { animation: fill var(--time) linear forwards; }
.rest .line { animation-play-state: paused; }
.still .on .line { animation: none; transform: none; }
@keyframes fill { to { transform: scaleY(1); } }
li button { all: unset; box-sizing: border-box; display: block; width: 100%; min-height: 44px; padding: 9px 0; font-weight: 700; font-size: 1.2em; line-height: 1.3; cursor: pointer; opacity: .62; transition: opacity .2s; }
li button:hover, .on button { opacity: 1; }
button:focus-visible { outline: 3px solid currentColor; outline-offset: 2px; border-radius: 6px; }
.body { padding-bottom: 14px; }
.scenes { display: grid; }
.scenes > div { grid-area: 1 / 1; min-width: 0; }
.scenes > div:not(.on) { visibility: hidden; opacity: 0; }
.toggle { all: unset; box-sizing: border-box; cursor: pointer; min-height: 44px; padding: 10px 0 10px 26px; font-size: .9em; text-decoration: underline; text-underline-offset: 3px; }
.still + .toggle { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .on .body { animation: in .5s cubic-bezier(.33, 1, .68, 1); }
  .scenes > div { transition: opacity .35s ease-out, visibility .35s; }
  @keyframes in { from { opacity: 0; transform: translateY(6px); } }
}`;
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let count = 0;

class AutoSteps extends (globalThis.HTMLElement ?? class {}) {
  #now = 0;
  connectedCallback() {
    if (!this.shadowRoot) this.#build();
    this.style.setProperty('--time', `${parseFloat(this.getAttribute('seconds')) || 6}s`);
    this.off = new AbortController();
    const why = new Set(['away']), { signal } = this.off;
    const rest = (name, on) => { why[on ? 'add' : 'delete'](name); this.list.classList.toggle('rest', why.size > 0); };
    this.rest = rest;
    this.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') rest('hover', true); }, { signal });
    this.addEventListener('pointerleave', () => rest('hover', false), { signal });
    this.addEventListener('focusin', (e) => rest('focus', e.target.matches(':focus-visible')), { signal });
    this.addEventListener('focusout', () => rest('focus', false), { signal });
    this.watcher = new IntersectionObserver(([e]) => rest('away', !e.isIntersecting), { threshold: .3 });
    this.watcher.observe(this);
    if (calm.matches) this.list.classList.add('still');
    calm.addEventListener('change', () => this.list.classList.toggle('still', calm.matches), { signal });
    this.show(this.#now);
  }
  disconnectedCallback() { this.off?.abort(); this.watcher?.disconnect(); }

  #build() {
    const id = `auto-steps-${++count}`;
    const steps = [...this.children].filter((c) => c.hasAttribute('data-step'));
    this.scenes = [...this.children].filter((c) => c.hasAttribute('data-scene'));
    steps.forEach((s, i) => { s.slot = `step-${i}`; });
    this.scenes.forEach((s, i) => { s.slot = `scene-${i}`; });
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${sheet}</style><div class="wrap"><div><ol>${steps.map((_, i) =>
      `<li><span class="line"></span><button type="button" aria-controls="${id}-${i}"></button><div class="body" id="${id}-${i}"><slot name="step-${i}"></slot></div></li>`).join('')
    }</ol><button type="button" class="toggle">Pause</button></div><div class="scenes">${this.scenes.map((_, i) => `<div><slot name="scene-${i}"></slot></div>`).join('')}</div></div>`;
    this.list = root.querySelector('ol');
    this.items = [...root.querySelectorAll('li')];
    this.frames = [...root.querySelectorAll('.scenes > div')];
    const toggle = root.querySelector('.toggle');
    let paused = false;
    toggle.addEventListener('click', () => { paused = !paused; toggle.textContent = paused ? 'Play' : 'Pause'; this.rest('paused', paused); });
    this.items.forEach((li, i) => {
      li.querySelector('button').textContent = steps[i].dataset.step;
      li.querySelector('button').addEventListener('click', () => { this.list.classList.add('still'); this.show(i); });
      // The line is the clock, so the two can never disagree.
      li.querySelector('.line').addEventListener('animationend', () => this.show((i + 1) % this.items.length));
    });
  }

  show(n) {
    this.#now = n;
    this.items.forEach((li, i) => {
      li.classList.toggle('on', i === n);
      li.querySelector('button').setAttribute('aria-expanded', i === n);
      li.querySelector('.body').hidden = i !== n;
    });
    this.frames.forEach((f, i) => f.classList.toggle('on', i === n));
    this.scenes.forEach((s, i) => s.toggleAttribute('data-active', i === n));
  }
}
globalThis.customElements?.get('auto-steps') ?? globalThis.customElements?.define('auto-steps', AutoSteps);
