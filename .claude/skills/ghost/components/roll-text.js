// <roll-text> - link text whose letters roll over when the link is hovered or focused.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <a href="/menu"><roll-text>Menu</roll-text></a>

const sheet = `
:host { display: inline-block; position: relative; }
.real { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.line { display: inline-flex; overflow: hidden; line-height: 1.3; white-space: pre; vertical-align: bottom; }
.line span { position: relative; display: inline-block; }
.line span::after { content: attr(data-c); position: absolute; left: 0; top: 100%; }
@media (prefers-reduced-motion: no-preference) {
  .line span { transition: transform .32s cubic-bezier(.16, 1, .3, 1) calc(var(--i) * 14ms); }
  .on span { transform: translateY(-100%); }
}`;

class RollText extends (globalThis.HTMLElement ?? class {}) {
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><span class="real"><slot></slot></span><span class="line" aria-hidden="true"></span>`;
    this.line = this.shadowRoot.querySelector('.line');
    this.#split();
    this.changes = new MutationObserver(() => this.#split());
    this.changes.observe(this, { childList: true, characterData: true, subtree: true });
    this.off = new AbortController();
    const target = this.closest('a, button') ?? this, { signal } = this.off;
    const set = (on) => () => this.line.classList.toggle('on', on);
    target.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') set(true)(); }, { signal });
    target.addEventListener('pointerleave', set(false), { signal });
    target.addEventListener('focus', () => { if (target.matches(':focus-visible')) set(true)(); }, { signal });
    target.addEventListener('blur', set(false), { signal });
  }
  disconnectedCallback() { this.changes?.disconnect(); this.off?.abort(); }
  #split() {
    this.line.replaceChildren(...[...this.textContent.trim()].map((c, i) => {
      const s = document.createElement('span');
      s.textContent = c; s.dataset.c = c; s.style.setProperty('--i', i);
      return s;
    }));
  }
}
globalThis.customElements?.get('roll-text') ?? globalThis.customElements?.define('roll-text', RollText);
